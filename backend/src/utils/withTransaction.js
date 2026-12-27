const pool = require('../database');

/**
 * Executa várias gravações como uma só: ou todas valem, ou nenhuma.
 * Dentro de fn, toda consulta deve usar a conexão recebida, passada como último
 * parâmetro dos models. Uma chamada sem ela fica fora da transação.
 * @param {Function} fn - Função assíncrona que recebe a conexão da transação
 * @returns {*} O retorno de fn, depois do commit
 */
async function withTransaction(fn) {
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();
    const result = await fn(connection);
    await connection.commit();
    connection.release();
    return result;
  } catch (error) {
    try {
      await connection.rollback();
      connection.release();
    } catch (rollbackError) {
      // Sem rollback confirmado, a conexão não pode voltar ao pool
      connection.destroy();
    }
    throw error;
  }
}

module.exports = { withTransaction };
