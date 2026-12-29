const User = require('../models/User');
const { withTransaction } = require('../utils/withTransaction');

/**
 * Transação sobre a agenda de um barbeiro. As operações na mesma agenda acontecem uma de cada vez,
 * então o que foi conferido dentro de fn continua valendo até a gravação.
 * A trava vem antes de qualquer leitura e em ordem de id, para duas operações não se esperarem.
 * @param {Array} userIds - Ids do barbeiro e do cliente, quando ele também precisa esperar a vez
 * @param {Function} fn - Função assíncrona que recebe a conexão da transação
 */
function withAgenda(userIds, fn) {
  const ids = [...new Set(userIds.map(Number))].sort((a, b) => a - b);

  return withTransaction(async (connection) => {
    for (const id of ids) {
      await User.lockById(id, connection);
    }
    return fn(connection);
  });
}

module.exports = { withAgenda };
