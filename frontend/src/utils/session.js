import { FEATURES, isEnabled } from '../config/features';

const VALID_ROLES = ['admin', 'barber', 'client'];
const SESSION_KEYS = ['token', 'user'];

export const SESSION_EXPIRED_EVENT = 'barberpro:session-expired';
let expired = false;

/** Com cookie, o navegador guarda a credencial fora do alcance da página: aqui só fica quem entrou. */
let currentUser = null;
const usesCookie = () => isEnabled(FEATURES.cookieSession);

export function getToken() {
  if (usesCookie()) return null;
  return localStorage.getItem('token') || sessionStorage.getItem('token');
}

export function clearSession() {
  currentUser = null;
  SESSION_KEYS.forEach((key) => {
    localStorage.removeItem(key);
    sessionStorage.removeItem(key);
  });
}

/** O servidor recusou a sessão: limpa os dados e avisa a aplicação. */
export function expireSession() {
  clearSession();
  expired = true;
  window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
}

/** Verdadeiro até a próxima entrada, para o login explicar por que apareceu. */
export function hasSessionExpired() {
  return expired;
}

/** Com `remember`, a sessão continua depois de fechar o navegador. */
export function saveSession({ token, user, remember }) {
  clearSession();
  expired = false;
  if (usesCookie()) {
    currentUser = user;
    return;
  }
  const storage = remember ? localStorage : sessionStorage;
  storage.setItem('token', token);
  storage.setItem('user', JSON.stringify(user));
}

/** Troca só o que mudou (nome, token novo), no mesmo lugar em que a sessão foi salva. */
export function updateSession({ token, user }) {
  if (usesCookie()) {
    currentUser = { ...currentUser, ...user };
    return;
  }
  const storage = localStorage.getItem('token') ? localStorage : sessionStorage;
  if (token) storage.setItem('token', token);
  if (user) storage.setItem('user', JSON.stringify({ ...getStoredUser(), ...user }));
}

/** Papel em minúsculas, ou null quando ele não é um dos conhecidos. */
function withValidRole(user) {
  const role = String(user?.role || '').toLowerCase();
  return VALID_ROLES.includes(role) ? { ...user, role } : null;
}

/** Usuário da sessão, ou null quando os dados estão ausentes ou com um papel desconhecido. */
export function getStoredUser() {
  if (usesCookie()) return withValidRole(currentUser);

  const stored = localStorage.getItem('user') || sessionStorage.getItem('user');
  if (!stored || !getToken()) return null;

  try {
    const user = withValidRole(JSON.parse(stored));
    if (!user) clearSession();
    return user;
  } catch {
    clearSession();
    return null;
  }
}
