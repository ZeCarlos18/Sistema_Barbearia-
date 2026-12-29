import { apiFetch, sendJson } from './apiClient';
import { FEATURES, isEnabled } from '../config/features';
import { clearSession, getStoredUser, saveSession } from '../utils/session';

export function login(credentials) {
  return sendJson('/api/auth/login', 'POST', credentials);
}

export function register(data) {
  return sendJson('/api/auth/register', 'POST', data);
}

/**
 * Com token, a sessão local termina mesmo que o servidor não responda. Com cookie, só o
 * servidor consegue apagá-lo: a falha sobe para a tela não dizer que a pessoa saiu.
 */
export async function logout() {
  try {
    await sendJson('/api/auth/logout', 'POST');
  } catch (error) {
    if (isEnabled(FEATURES.cookieSession) && error.status !== 401) throw error;
  }
  clearSession();
}

/** Ao abrir o site com sessão por cookie, pergunta à API quem está logado. */
export async function restoreSession() {
  let payload;
  try {
    payload = await apiFetch('/api/users/profile', { anonymousOk: true });
  } catch (error) {
    if (error.status !== 401) throw error;
    return;
  }
  // Se a pessoa entrou enquanto a resposta vinha, vale quem acabou de entrar.
  if (!getStoredUser()) saveSession({ user: payload.data || payload.user });
}

export function requestPasswordReset(email) {
  return sendJson('/api/auth/forgot-password', 'POST', { email });
}

export function validateResetToken(token) {
  return apiFetch(`/api/auth/reset-password/${encodeURIComponent(token)}`);
}

export function confirmEmail(token) {
  return apiFetch(`/api/auth/confirm-email/${encodeURIComponent(token)}`);
}

export function resetPassword(data) {
  return sendJson('/api/auth/reset-password', 'POST', data);
}
