const pool = require('../database');
const AppError = require('./AppError');
const { isId } = require('./validation');

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

/**
 * Ler a página pedida em ?page&limit
 * @param {Object} query - req.query
 * @returns {Object} { page, limit, offset }, ou null se o pedido é da lista inteira
 */
function parsePage({ page, limit }) {
  if (page === undefined && limit === undefined) return null;

  const [number, size] = [page ?? 1, limit ?? DEFAULT_LIMIT];
  const offset = (number - 1) * size;
  if (!isId(number) || !isId(size) || size > MAX_LIMIT || !Number.isSafeInteger(offset)) {
    throw new AppError(400, 'VALIDATION_ERROR', `Informe uma página a partir de 1 e um limite de 1 a ${MAX_LIMIT}.`);
  }

  return { page: Number(number), limit: Number(size), offset };
}

/**
 * Buscar uma lista, inteira ou por página
 * @param {Object} list - { sql, count, params }: a consulta em ordem e a que conta os registros
 * @param {Object} page - Como em parsePage
 * @returns {Object} { data } e, por página, meta: { page, limit, total }
 */
async function findPage({ sql, count, params = [] }, page) {
  if (!page) {
    const [data] = await pool.query(sql, params);
    return { data };
  }

  const { limit, offset } = page;
  const [[{ total }]] = await pool.query(count, params);
  const [data] = await pool.query(`${sql} LIMIT ? OFFSET ?`, [...params, limit, offset]);
  return { data, meta: { page: page.page, limit, total } };
}

module.exports = { parsePage, findPage };
