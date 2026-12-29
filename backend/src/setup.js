const mysql = require('mysql2/promise');
require('dotenv').config();
const { migrate } = require('./utils/migrations');
const { buildMysqlConfig } = require('./utils/mysqlConfig');

/**
 * Cria o banco, se ele ainda não existir, e aplica todas as migrações que faltam.
 * Num banco com dados, faça um backup antes.
 */
async function setupDatabase() {
  if (!process.env.DB_HOST || !process.env.DB_USER || process.env.DB_PASSWORD === undefined) {
    throw new Error('DB_HOST, DB_USER e DB_PASSWORD devem ser definidos no ambiente');
  }

  const name = process.env.DB_NAME || 'barbearia_db';
  const connection = await mysql.createConnection(buildMysqlConfig());
  await connection.query('CREATE DATABASE IF NOT EXISTS ??', [name]);
  await connection.end();

  const { applied } = await migrate(['boot', 'manual']);
  applied.forEach((file) => console.log(`✅ ${file}`));
  console.log(applied.length > 0 ? `Banco "${name}" pronto.` : `Banco "${name}" já estava em dia.`);
}

setupDatabase().catch((error) => {
  console.error('❌ Erro ao preparar o banco de dados:', error.sqlMessage || error.message || error.code);
  console.error('   Verifique se o MySQL está rodando e se o arquivo .env está correto.');
  process.exit(1);
});
