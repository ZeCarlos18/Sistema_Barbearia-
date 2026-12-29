/**
 * Os testes rodam em um banco vazio, criado no começo e apagado no fim. Do .env vêm o servidor, o
 * usuário e a senha; o banco de desenvolvimento não é tocado.
 */
require('dotenv').config();

if (!['localhost', '127.0.0.1', '::1'].includes(process.env.DB_HOST || 'localhost')) {
  throw new Error('Os testes criam e apagam bancos, por isso só rodam com DB_HOST local.');
}

const database = `${process.env.DB_NAME || 'barbearia_db'}_test`;

Object.assign(process.env, {
  DB_NAME: database,
  JWT_SECRET: 'segredo-dos-testes',
  // Sem estas credenciais, nenhum e-mail sai
  GMAIL_USER: '',
  GMAIL_CLIENT_ID: '',
  GMAIL_CLIENT_SECRET: '',
  GMAIL_REFRESH_TOKEN: ''
});

const bcryptjs = require('bcryptjs');
const mysql = require('mysql2/promise');
const { migrate } = require('../src/utils/migrations');
const { buildMysqlConfig } = require('../src/utils/mysqlConfig');
const { toShopTime } = require('../src/utils/shopTime');

const PASSWORD = 'Teste@2027';
const PASSWORD_HASH = bcryptjs.hashSync(PASSWORD, 4);
const DAY_MS = 24 * 60 * 60 * 1000;

let db;
let server;
let users = 0;

async function onServer(sql) {
  const connection = await mysql.createConnection(buildMysqlConfig());
  await connection.query(sql, [database]);
  await connection.end();
}

async function startApi() {
  await onServer('DROP DATABASE IF EXISTS ??');
  await onServer('CREATE DATABASE ??');
  await migrate(['boot', 'manual']);

  // Só agora, porque a API procura o banco assim que é carregada
  db = require('../src/database');
  const app = require('../src/index');
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });
}

/** Fala direto com o banco dos testes. */
const query = (sql, params) => db.query(sql, params);

async function stopApi() {
  server?.close();
  await db.end();
  await onServer('DROP DATABASE IF EXISTS ??');
}

/**
 * Chamar a API
 * @param {String} method - Método HTTP
 * @param {String} route - Caminho, a partir de /api
 * @param {Object} options - { as: quem chama (createUser), body }
 * @returns {Object} { status, code, data, body }
 */
async function call(method, route, { as, body } = {}) {
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api${route}`, {
    method,
    headers: {
      ...(as && { Authorization: `Bearer ${as.token}` }),
      ...(body && { 'Content-Type': 'application/json' })
    },
    body: body && JSON.stringify(body)
  });
  const json = await response.json();

  return { status: response.status, code: json.error?.code, data: json.data, body: json };
}

/** Cria uma pessoa e entra com ela. */
async function createUser(role = 'client') {
  users += 1;
  const user = {
    name: `Pessoa ${users}`,
    email: `pessoa${users}@teste.local`,
    phone: `859${String(users).padStart(8, '0')}`,
    password: PASSWORD
  };
  const [{ insertId }] = await query(
    'INSERT INTO users (name, email, phone, password, role) VALUES (?, ?, ?, ?, ?)',
    [user.name, user.email, user.phone, PASSWORD_HASH, role]
  );
  if (role === 'barber') await query('INSERT INTO barbers (user_id) VALUES (?)', [insertId]);

  const { body } = await call('POST', '/auth/login', { body: { email: user.email, password: PASSWORD } });
  return { ...user, id: insertId, token: body.token };
}

const createUsers = (count, role) => Promise.all(Array.from({ length: count }, () => createUser(role)));

async function createService({ duration = 30, price = 25 } = {}) {
  const [{ insertId }] = await query(
    'INSERT INTO services (name, description, price, duration) VALUES (?, ?, ?, ?)',
    [`Serviço de ${duration} min`, 'Para os testes', price, duration]
  );
  return { id: insertId, duration, price };
}

/** Dia da barbearia, contado a partir de hoje. */
const dayFromNow = (days) => toShopTime(Date.now() + days * DAY_MS).slice(0, 10);

/** Grava um atendimento direto no banco, para montar situações que a API não deixa criar. */
async function insertAppointment({ client, barber, service, date, time, status = 'confirmed' }) {
  const [{ insertId }] = await query(
    `INSERT INTO appointments (user_id, barber_id, service_id, price, date, time, end_time, status)
     VALUES (?, ?, ?, ?, ?, ?, ADDTIME(?, SEC_TO_TIME(? * 60)), ?)`,
    [client.id, barber.id, service.id, service.price, date, time, time, service.duration, status]
  );
  return insertId;
}

async function statusOf(table, id) {
  const [[row]] = await query('SELECT status FROM ?? WHERE id = ?', [table, id]);
  return row?.status;
}

module.exports = {
  call,
  createService,
  createUser,
  createUsers,
  dayFromNow,
  insertAppointment,
  query,
  startApi,
  statusOf,
  stopApi
};
