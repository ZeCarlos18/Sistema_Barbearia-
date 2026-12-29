const User = require('../models/User');
const { withTransaction } = require('../utils/withTransaction');

const MAX_ATTEMPTS = 3;

/**
 * Transação sobre a agenda de um barbeiro. As operações na mesma agenda acontecem uma de cada vez,
 * então o que foi conferido dentro de fn continua valendo até a gravação.
 * A trava vem antes de qualquer leitura e em ordem de id, para duas operações não se esperarem.
 * Se mesmo assim o banco desfizer a transação por causa de outra, ela é refeita desde o começo;
 * por isso fn só deve gravar pela conexão recebida.
 * @param {Array} userIds - Ids do barbeiro e do cliente, quando ele também precisa esperar a vez
 * @param {Function} fn - Função assíncrona que recebe a conexão da transação
 */
async function withAgenda(userIds, fn) {
  const ids = [...new Set(userIds.map(Number))].sort((a, b) => a - b);

  for (let attempt = 1; ; attempt++) {
    try {
      return await withTransaction(async (connection) => {
        for (const id of ids) {
          await User.lockById(id, connection);
        }
        return fn(connection);
      });
    } catch (error) {
      if (error.code !== 'ER_LOCK_DEADLOCK' || attempt === MAX_ATTEMPTS) throw error;
    }
  }
}

module.exports = { withAgenda };
