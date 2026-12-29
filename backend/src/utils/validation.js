/** Número inteiro positivo, como os ids do banco. */
const isId = (value) => ['string', 'number'].includes(typeof value) && /^[1-9]\d*$/.test(value);

/** Data "YYYY-MM-DD" que existe no calendário. */
const isDate = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.getMonth() === month - 1 && date.getDate() === day;
};

/** Hora "HH:MM", de 00:00 a 23:59. */
const isTime = (value) => typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);

module.exports = { isId, isDate, isTime };
