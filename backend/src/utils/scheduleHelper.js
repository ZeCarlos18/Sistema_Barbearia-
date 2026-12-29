// Horário da barbearia, usado pelo barbeiro que ainda não definiu o próprio
const OPENING = '09:00';
const CLOSING = '19:00';
const SLOT_MINUTES = 30;
const DAY_MINUTES = 24 * 60;

/** "HH:MM" ou "HH:MM:SS" em minutos desde a meia-noite. */
function toMinutes(time) {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

/** Minutos desde a meia-noite em "HH:MM". */
function toTime(minutes) {
  const hours = String(Math.floor(minutes / 60)).padStart(2, '0');
  return `${hours}:${String(minutes % 60).padStart(2, '0')}`;
}

/** Diz se dois períodos se cruzam. Um pode começar no minuto em que o outro termina. */
function overlaps(startA, endA, startB, endB) {
  return startA < endB && endA > startB;
}

/**
 * Períodos em que o barbeiro atende numa data, em minutos e em ordem.
 * Sem horário definido, vale o funcionamento da barbearia.
 */
function workingPeriods(workingHours, date) {
  if (workingHours.length === 0) return [{ start: toMinutes(OPENING), end: toMinutes(CLOSING) }];

  const [year, month, day] = date.split('-').map(Number);
  const weekday = new Date(year, month - 1, day).getDay();
  return workingHours
    .filter((period) => period.weekday === weekday)
    .map((period) => ({ start: toMinutes(period.start_time), end: toMinutes(period.end_time) }));
}

/** Horários em que um atendimento pode começar num período, de 30 em 30 minutos. */
function slotsIn({ start, end }) {
  const slots = [];
  for (let slot = start; slot < end; slot += SLOT_MINUTES) slots.push(slot);
  return slots;
}

/** Intervalos entre os períodos de um dia, como o almoço. */
function breaksBetween(periods) {
  return periods
    .slice(1)
    .map((period, i) => ({ start: periods[i].end, end: period.start }))
    .filter(({ start, end }) => start < end);
}

/**
 * Período do dia coberto por um bloqueio (RF12), em minutos. O fim fica de fora: até as 15:00
 * libera as 15:00. Sem hora, vale o dia todo; com início e fim iguais, só aquele horário.
 */
function blockPeriod({ start_time: startTime, end_time: endTime }) {
  if (!startTime || !endTime) return { start: 0, end: DAY_MINUTES };
  const start = toMinutes(startTime);
  const end = toMinutes(endTime);
  return { start, end: end > start ? end : start + SLOT_MINUTES };
}

/** Diz se um bloqueio cobre o horário. */
function blocksTime(block, time) {
  const { start, end } = blockPeriod(block);
  const moment = toMinutes(time);
  return moment >= start && moment < end;
}

const pad = (number) => String(number).padStart(2, '0');

/** Data de um Date em "YYYY-MM-DD", no horário local. */
function toDate(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Instante de um Date em "YYYY-MM-DD HH:MM:SS", no horário local. */
function toDateTime(date) {
  return `${toDate(date)} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

/** Data e hora de um registro da agenda em "YYYY-MM-DD" e "HH:MM". */
function slotOf({ date, time }) {
  return { date: date instanceof Date ? toDate(date) : date, time: time.slice(0, 5) };
}

/** Momento em que um registro da agenda começa. */
function startOf(record) {
  const { date, time } = slotOf(record);
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, month - 1, day, 0, toMinutes(time));
}

module.exports = {
  OPENING,
  CLOSING,
  SLOT_MINUTES,
  toMinutes,
  toTime,
  toDateTime,
  slotOf,
  startOf,
  overlaps,
  workingPeriods,
  slotsIn,
  breaksBetween,
  blockPeriod,
  blocksTime
};
