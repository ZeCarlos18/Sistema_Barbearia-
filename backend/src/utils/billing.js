const { shopNow } = require('./shopTime');

const inReais = (cents) => cents / 100;

/**
 * Contagem e valores de uma lista de agendamentos, sem os cancelados e as faltas. Vale sempre o
 * preço gravado em cada agendamento, e não o preço atual do serviço.
 * @param {Array} list - Registros com date, time, status e price
 * @returns {Object} appointments (quantos são), completed (concluídos), remaining (quantos ainda
 *   vão começar), forecast (valor de todos) e billed (valor dos concluídos)
 */
function summarizeBilling(list) {
  const now = shopNow();
  let appointments = 0;
  let completed = 0;
  let remaining = 0;
  let forecast = 0;
  let billed = 0;

  for (const { date, time, status, price } of list) {
    if (!['pending', 'confirmed', 'completed'].includes(status)) continue;

    // Em centavos, para a soma não acumular erro de arredondamento
    const cents = Math.round(Number(price) * 100);
    appointments += 1;
    forecast += cents;
    if (status === 'completed') {
      completed += 1;
      billed += cents;
    } else if (`${date} ${time.slice(0, 5)}` >= `${now.date} ${now.time}`) {
      remaining += 1;
    }
  }

  return { appointments, completed, remaining, forecast: inReais(forecast), billed: inReais(billed) };
}

module.exports = { summarizeBilling };
