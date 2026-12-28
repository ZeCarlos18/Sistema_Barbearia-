import { addDays, isPast, parseDay, toDay, toTime, todayISO } from './dateUtils';

const OPENING = '09:00';
const CLOSING = '19:00';

const toMinutes = (time) => {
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
export function daySlots(start = OPENING, end = CLOSING) {
  const slots = [];
  for (let minute = toMinutes(start); minute < toMinutes(end); minute += 30) {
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
 * confirmados; os já encerrados de hoje vêm do painel do barbeiro.
 */
export function mergeDay(schedule, dashboard, day) {
  const known = new Set(schedule.map((item) => item.id));
  const finished = (dashboard?.appointments.today || []).filter(
    (item) => !known.has(item.id) && toDay(item.date) === day,
  );
  return [...schedule, ...finished]
    .filter((item) => item.status !== 'cancelled')
    .sort((a, b) => a.time.localeCompare(b.time));
}

/** Bloqueio que cobre o horário, ou undefined. Sem hora, o bloqueio vale o dia todo. */
export function findBlock(blocks, day, time) {
  return blocks.find((block) => {
    const inDay = block.start_date.slice(0, 10) <= day && day <= block.end_date.slice(0, 10);
    if (!inDay) return false;
    if (!block.start_time || !block.end_time) return true;
    return toTime(block.start_time) <= time && time <= toTime(block.end_time);
  });
}
