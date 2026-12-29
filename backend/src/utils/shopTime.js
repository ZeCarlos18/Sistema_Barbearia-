const TIME_ZONE = 'America/Fortaleza';

// Na Suécia, data e hora se escrevem "YYYY-MM-DD HH:MM:SS"
const formatter = new Intl.DateTimeFormat('sv-SE', {
  timeZone: TIME_ZONE,
  dateStyle: 'short',
  timeStyle: 'medium'
});

/** Um instante no relógio da barbearia, em "YYYY-MM-DD HH:MM:SS". */
const toShopTime = (instant) => formatter.format(instant);

/**
 * Agora na barbearia, qualquer que seja o fuso do servidor
 * @returns {Object} { date: "YYYY-MM-DD", time: "HH:MM" }
 */
function shopNow() {
  const [date, time] = toShopTime(new Date()).split(' ');
  return { date, time: time.slice(0, 5) };
}

/** Instante em que um registro da agenda, com data e hora da barbearia, começa. */
function startOf({ date, time }) {
  const asUtc = Date.parse(`${date}T${time.slice(0, 5)}Z`);
  const offset = Date.parse(`${toShopTime(asUtc).replace(' ', 'T')}Z`) - asUtc;
  return new Date(asUtc - offset);
}

module.exports = { shopNow, startOf, toShopTime };
