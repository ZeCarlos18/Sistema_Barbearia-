import { FEATURES, isEnabled } from '../config/features';
import { expireSession, getToken } from '../utils/session';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  import.meta.env.REACT_APP_API_BASE_URL ||
  'http://localhost:3001';

export class ApiError extends Error {
  constructor(message, { status = 0, code = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

async function readBody(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

/** Com cookie, as chamadas saem pelo endereço do próprio site, que as encaminha à API (C-08). */
function buildRequest(endpoint, options) {
  const headers = { 'Content-Type': 'application/json', ...options.headers };
  if (isEnabled(FEATURES.cookieSession)) {
    if (options.method && options.method !== 'GET') headers['X-Requested-With'] = 'barberpro';
    return [endpoint, { ...options, headers }];
  }
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  return [`${API_BASE_URL}${endpoint}`, { ...options, headers }];
}

/** `anonymousOk`: um 401 só quer dizer que ninguém entrou, não que a sessão terminou. */
export async function apiFetch(endpoint, { anonymousOk = false, ...options } = {}) {
  let response;
  try {
    response = await fetch(...buildRequest(endpoint, options));
  } catch {
    throw new ApiError('Sem conexão com o servidor. Confira sua internet e tente de novo.');
  }

  const payload = await readBody(response);
  if (response.ok) return payload || {};

  // Um 401 do login é senha errada; em qualquer outra rota, a sessão terminou.
  const sessionEnded = !anonymousOk && !endpoint.startsWith('/api/auth/login');
  if (response.status === 401 && sessionEnded) expireSession();

  throw new ApiError(
    payload?.message || 'Não foi possível concluir. Tente de novo em instantes.',
    { status: response.status, code: payload?.error?.code || null },
  );
}

const PAGE_SIZE = 20;

/** Uma página da lista (C-16). Sem `meta`, a API mandou a lista inteira. */
export async function fetchPage(endpoint, page) {
  const { data, meta } = await apiFetch(`${endpoint}?page=${page}&limit=${PAGE_SIZE}`);
  const items = data || [];
  return {
    items,
    page,
    total: meta?.total ?? items.length,
    hasMore: Boolean(meta) && items.length > 0 && meta.page * meta.limit < meta.total,
  };
}

export function sendJson(endpoint, method, body) {
  return apiFetch(endpoint, { method, body: body && JSON.stringify(body) });
}
