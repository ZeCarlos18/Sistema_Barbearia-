/**
 * Juntar os serviços de um mesmo atendimento
 * @param {Array} services - Registros de services, na ordem escolhida
 * @returns {Object} services; price e duration, somados; e mustEndByClosing: um serviço só pode
 *   passar da hora de fechar, desde que comece antes, mas vários juntos precisam terminar até lá
 */
function combineServices(services) {
  // Em centavos, para a soma não acumular erro de arredondamento
  const cents = services.reduce((total, { price }) => total + Math.round(Number(price) * 100), 0);

  return {
    services,
    price: cents / 100,
    duration: services.reduce((total, { duration }) => total + duration, 0),
    mustEndByClosing: services.length > 1
  };
}

module.exports = { combineServices };
