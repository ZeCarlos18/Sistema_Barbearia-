const AppError = require('./AppError');
const { CLOSING, OPENING, toTime, toMinutes } = require('./scheduleHelper');
const { isTime } = require('./validation');

const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];

const invalid = (message) => new AppError(400, 'VALIDATION_ERROR', message);

const isWeekday = (day) => Number.isInteger(day) && day >= 0 && day <= 6;

/** Dias enviados como lista ou como o texto dela, "[1,2,3]". */
function parseDays(raw) {
  let days = raw ?? [];
  try {
    if (typeof days === 'string') days = JSON.parse(days);
  } catch {
    days = null;
  }
  if (!Array.isArray(days) || !days.every(isWeekday)) {
    throw invalid('Dias de atendimento inválidos. Use números de 0 (domingo) a 6 (sábado).');
  }
  return [...new Set(days)];
}

/** Um horário só, repetido em todos os dias escolhidos. */
function repeatOnDays({ availableDays, startTime, endTime }) {
  const days = parseDays(availableDays);
  if (days.length === 0 && !startTime && !endTime) return [];

  return (days.length > 0 ? days : ALL_DAYS).map((weekday) => ({
    weekday,
    startTime: startTime || OPENING,
    endTime: endTime || CLOSING
  }));
}

/**
 * Horários de atendimento de um barbeiro, a partir do corpo do pedido
 * @param {Object} body - {workingHours} com uma lista de { weekday, startTime, endTime }, que pode
 *   repetir o dia para deixar um intervalo; sem ela, valem {availableDays, startTime, endTime}
 * @returns {Array} Lista em ordem. Vazia quando vale o horário da barbearia
 */
function parseWorkingHours({ workingHours, ...sameHours }) {
  const hours = workingHours ?? repeatOnDays(sameHours);
  if (!Array.isArray(hours)) throw invalid('Informe os horários de atendimento em uma lista.');

  const sorted = hours
    .map((period) => {
      const { weekday, startTime, endTime } = period || {};
      if (!isWeekday(weekday)) {
        throw invalid('Dia de atendimento inválido. Use números de 0 (domingo) a 6 (sábado).');
      }
      if (!isTime(startTime) || !isTime(endTime) || startTime >= endTime) {
        throw invalid('Horário de atendimento inválido. Use HH:MM, com o término depois do início.');
      }
      return { weekday, startTime, endTime };
    })
    .sort((a, b) => a.weekday - b.weekday || a.startTime.localeCompare(b.startTime));

  sorted.forEach((period, i) => {
    const previous = sorted[i - 1];
    if (previous?.weekday === period.weekday && period.startTime < previous.endTime) {
      throw invalid('Há horários de atendimento que se cruzam no mesmo dia.');
    }
  });
  return sorted;
}

module.exports = { parseWorkingHours };
