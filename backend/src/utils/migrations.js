const path = require('path');
const knex = require('knex');
const mysql = require('mysql2/promise');
const { buildMysqlConfig } = require('./mysqlConfig');

const TURN_WAIT_SECONDS = 60;

const configOf = (group) => ({
  directory: path.join(__dirname, '../../migrations', group),
  tableName: `migrations_${group}`,
  // O banco pode ter recebido migrações de uma versão mais nova, que esta não conhece
  disableMigrationsListValidation: true,
  // No MySQL, mudar a estrutura encerra a transação em andamento
  disableTransactions: true
});

/** Deixa um processo migrar de cada vez. A vez acaba com a conexão, mesmo se o processo cair. */
async function takeTurn(connection) {
  const [[{ taken }]] = await connection.query(
    "SELECT GET_LOCK(CONCAT(DATABASE(), '.migrations'), ?) AS taken",
    [TURN_WAIT_SECONDS]
  );
  if (!taken) throw new Error('Outro processo está migrando o banco. Tente de novo em instantes.');
}

/**
 * Aplica as migrações que faltam, na ordem dos números
 * @param {Array} groups - 'boot' (só acréscimos, na partida do servidor) e 'manual' (mudam ou
 *   removem o que existe, só no `npm run setup`)
 * @returns {Object} { applied, pending }: aplicadas agora e as do grupo manual que ainda faltam
 */
async function migrate(groups) {
  const connection = buildMysqlConfig({ database: process.env.DB_NAME || 'barbearia_db' });
  const turn = await mysql.createConnection(connection);
  const db = knex({ client: 'mysql2', connection, pool: { min: 0, max: 1 } });

  try {
    await takeTurn(turn);

    const applied = [];
    for (const group of groups) {
      // Só este processo está migrando: uma trava do knex aqui sobrou de uma execução interrompida
      await db.migrate.forceFreeMigrationsLock(configOf(group));
      const [, files] = await db.migrate.latest(configOf(group));
      applied.push(...files.map((file) => `${group}/${file}`));
    }

    const [, pending] = await db.migrate.list(configOf('manual'));
    return { applied, pending: pending.map(({ file }) => file) };
  } finally {
    await db.destroy();
    await turn.end();
  }
}

module.exports = { migrate };
