const BUSINESS_START_HOUR = 9;
const BUSINESS_END_HOUR = 19;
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

/**
 * Normaliza um valor de horário vindo do MySQL (string "HH:MM:SS" ou objeto Date/TIME)
 * para o formato "HH:MM".
 */
function normalizeTimeValue(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string') return value.substring(0, 5);
  const hours = String(value.getHours()).padStart(2, '0');
  const minutes = String(value.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

/**
 * Gera a grade de horários de funcionamento da barbearia (9h às 19h, de 30 em 30 minutos)
 */
function generateTimeSlots() {
  const slots = [];
  for (let hour = BUSINESS_START_HOUR; hour < BUSINESS_END_HOUR; hour++) {
    slots.push(`${hour.toString().padStart(2, '0')}:00`);
    slots.push(`${hour.toString().padStart(2, '0')}:30`);
  }
  return slots;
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

/**
 * Constrói a lista de horários bloqueados por indisponibilidades ativas (RF12) de um barbeiro.
 * Retorna { fullDayBlocked, blockedTimes }.
 */
function buildUnavailabilityBlocks(activeUnavailabilities) {
  const fullDayBlocked = activeUnavailabilities.some(
    (u) => u.start_time === null && u.end_time === null
  );

  const blockedTimes = generateTimeSlots().filter((slot) =>
    activeUnavailabilities.some((u) => blocksTime(u, slot))
  );

  return { fullDayBlocked, blockedTimes };
}

module.exports = {
  BUSINESS_START_HOUR,
  BUSINESS_END_HOUR,
  SLOT_MINUTES,
  toMinutes,
  toTime,
  normalizeTimeValue,
  generateTimeSlots,
  blockPeriod,
  blocksTime,
  buildUnavailabilityBlocks
};
