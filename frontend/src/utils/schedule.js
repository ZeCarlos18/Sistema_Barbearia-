import { addDays, isPast, parseDay, toDay, toTime, todayISO } from './dateUtils';
import { formatDuration, plural } from './format';

const OPENING = '09:00';
const CLOSING = '19:00';
const SLOT_MINUTES = 30;

export const toMinutes = (time) => {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
};

const toLabel = (minutes) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

/** Hora em que um serviço de `duration` minutos termina. */
export function endTime(time, duration) {
  return toLabel(toMinutes(toTime(time)) + (Number(duration) || 0));
}

/** Horários de 30 em 30 minutos, das 9h às 19h, como a API gera. */
function daySlots(start = OPENING, end = CLOSING) {
  const slots = [];
  for (let minute = toMinutes(start); minute < toMinutes(end); minute += SLOT_MINUTES) {
    slots.push(toLabel(minute));
  }
  return slots;
}

function parseDays(value) {
  if (Array.isArray(value)) return value.map(Number);
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.map(Number) : [];
  } catch {
    return String(value).split(',').map(Number).filter((day) => !Number.isNaN(day));
  }
}

/** Expediente do barbeiro. Sem cadastro de dias ou horas, vale o da barbearia. */
export function readWorkingHours(schedule) {
  const days = parseDays(schedule?.available_days);
  return {
    days,
    start: toTime(schedule?.start_time) || OPENING,
    end: toTime(schedule?.end_time) || CLOSING,
  };
}

export function isWorkingDay(hours, iso) {
  return !hours || hours.days.length === 0 || hours.days.includes(parseDay(iso).getDay());
}

/** Primeiro dia com atendimento a partir de hoje; hoje só conta antes do fim do expediente. */
export function firstOpenDay(hours) {
  const today = todayISO();
  const start = isPast(today, hours.end) ? addDays(today, 1) : today;
  const week = Array.from({ length: 7 }, (_, index) => addDays(start, index));
  return week.find((day) => isWorkingDay(hours, day)) || start;
}

/**
 * Situação de cada horário do dia: available, occupied ou blocked.
 * Usa `slots` e `closed` da API quando vierem; senão, deduz pelos horários livres.
 */
export function buildDaySlots({ day, response, hours }) {
  if (response.closed || !isWorkingDay(hours, day)) return { closed: true, slots: [] };

  const all =
    response.slots ||
    daySlots().map((time) => ({
      time,
      status: response.availableTimes.includes(time) ? 'available' : 'occupied',
    }));

  const slots = all.filter(
    ({ time }) => !isPast(day, time) && (!hours || (time >= hours.start && time < hours.end)),
  );
  return { closed: false, slots };
}

/**
 * Agendamentos do dia, sem os cancelados e em ordem. A rota da agenda só devolve os
 * confirmados; os já encerrados chegam por outra rota, em `others`.
 */
export function mergeDay(schedule, others, day) {
  const known = new Set(schedule.map((item) => item.id));
  const finished = others.filter((item) => !known.has(item.id) && toDay(item.date) === day);
  return [...schedule, ...finished]
    .filter((item) => item.status !== 'cancelled')
    .sort((a, b) => a.time.localeCompare(b.time));
}

/** Hora em que o bloqueio termina. Com início e fim iguais, ele vale só para aquela meia hora. */
export const blockEnd = ({ start_time: start, end_time: end }) =>
  start === end ? endTime(start, SLOT_MINUTES) : toTime(end);

/** Bloqueio que cobre o horário, ou undefined. Sem hora, o bloqueio vale o dia todo. */
export function findBlock(blocks, day, time) {
  return blocks.find((block) => {
    const inDay = block.start_date.slice(0, 10) <= day && day <= block.end_date.slice(0, 10);
    if (!inDay) return false;
    if (!block.start_time || !block.end_time) return true;
    return toTime(block.start_time) <= time && time < blockEnd(block);
  });
}

export const isOpen = ({ status }) => status === 'pending' || status === 'confirmed';

const lengthOf = (appointment) => Number(appointment.service_duration) || SLOT_MINUTES;

/**
 * Em que pé está o atendimento: done, missed, now (na cadeira), late (já devia ter
 * terminado e ninguém concluiu) ou next.
 */
export function visitState(appointment) {
  if (appointment.status === 'completed') return 'done';
  if (!isOpen(appointment)) return 'missed';
  if (!isPast(appointment.date, appointment.time)) return 'next';
  return isPast(appointment.date, endTime(appointment.time, lengthOf(appointment))) ? 'late' : 'now';
}

/**
 * O dia em ordem, um item por atendimento, bloqueio ou meia hora vaga. `kind` é visit, block,
 * free ou past. A meia hora em que um atendimento ainda está acontecendo não aparece.
 */
export function buildDay({ date, hours, blocks, appointments }) {
  const visits = appointments.map((appointment) => ({
    kind: 'visit',
    time: toTime(appointment.time),
    end: endTime(appointment.time, lengthOf(appointment)),
    appointment,
  }));
  const slots = isWorkingDay(hours, date) ? daySlots(hours.start, hours.end) : [];
  const items = [];

  slots.forEach((time) => {
    if (visits.some((visit) => visit.time <= time && time < visit.end)) return;
    const end = endTime(time, SLOT_MINUTES);
    const block = findBlock(blocks, date, time);
    const last = items[items.length - 1];
    if (block && last?.block === block && last.end === time) last.end = end;
    else if (block) items.push({ kind: 'block', time, end, block });
    else items.push({ kind: isPast(date, time) ? 'past' : 'free', time, end });
  });
  return [...items, ...visits].sort((a, b) => a.time.localeCompare(b.time));
}

/** Junta as meias horas livres seguidas num intervalo só, que acaba no que vem depois (`next`). */
export function mergeFree(items) {
  const merged = [];
  items.forEach((item) => {
    const last = merged[merged.length - 1];
    if (item.kind === 'free' && last?.kind === 'free' && last.end === item.time) last.end = item.end;
    else {
      if (last?.kind === 'free') {
        last.next = item;
        if (item.time < last.end) last.end = item.time;
      }
      merged.push({ ...item });
    }
  });
  return merged;
}

const WEEK = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

/** [1, 2, 3, 4, 5, 6] vira "de segunda a sábado"; dias soltos viram uma lista. */
export function describeWeek(days) {
  if (days.length === 7) return 'todos os dias';
  const names = days.map((day) => WEEK[day]);
  const straight = days.every((day, index) => index === 0 || day === days[index - 1] + 1);
  if (straight && days.length > 2) return `de ${names[0]} a ${names[names.length - 1]}`;
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}` : names.join('');
}

/** "09:00" vira "9h"; "09:30" vira "9h30". */
export const formatHour = (time) => time.replace(/^0/, '').replace(':', 'h').replace(/h00$/, 'h');

/** O primeiro intervalo livre do dia e o que vem depois dele. */
export const firstGap = (items) => mergeFree(items).find(({ kind }) => kind === 'free');

/** O intervalo livre a partir de um horário, até o próximo cliente, bloqueio ou fim do dia. */
export const freeFrom = (items, time) => firstGap(items.filter((item) => item.time >= time));

/** "1 h 30 min" */
export const gapLength = ({ time, end }) => formatDuration(toMinutes(end) - toMinutes(time));

/** "3 atendidos, 1 agora, 1 por vir" */
export function describeDay(appointments) {
  const count = (state) => appointments.filter((item) => visitState(item) === state).length;
  const parts = [
    [count('done'), (n) => plural(n, 'atendido', 'atendidos')],
    [count('late'), (n) => `${n} a concluir`],
    [count('now'), (n) => `${n} agora`],
    [count('next'), (n) => `${n} por vir`],
    [count('missed'), (n) => plural(n, 'falta', 'faltas')],
  ];
  return parts
    .filter(([n]) => n > 0)
    .map(([n, text]) => text(n))
    .join(', ');
}
