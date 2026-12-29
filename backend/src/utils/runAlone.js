const pool = require('../database');

/**
 * Executa uma rotina se nenhum outro servidor ligado ao mesmo banco estiver nela
 * @param {String} name - Nome da rotina
 * @param {Function} fn - Função assíncrona da rotina
 * @returns {Boolean} false se a rotina já estava em execução
 */
async function runAlone(name, fn) {
  const connection = await pool.getConnection();

  try {
    const [[{ taken }]] = await connection.query("SELECT GET_LOCK(CONCAT(DATABASE(), '.', ?), 0) AS taken", [name]);
    if (!taken) return false;

    try {
      await fn();
      return true;
    } finally {
      await connection.query("DO RELEASE_LOCK(CONCAT(DATABASE(), '.', ?))", [name]);
    }
  } catch (error) {
    // Sem saber se a trava foi solta, a conexão não volta ao pool: ao fechar, o banco solta a trava
    connection.destroy();
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = { runAlone };
