import { apiFetch, sendJson } from './apiClient';

export async function fetchTeam() {
  const payload = await apiFetch('/api/admin/barbers');
  return payload.data || payload.barbers || [];
}

export async function fetchTeamMember(barberId) {
  const payload = await apiFetch(`/api/admin/barbers/${barberId}`);
  return payload.data;
}

export function createBarber(data) {
  return sendJson('/api/admin/barbers', 'POST', data);
}

export function resendInvite(barberId) {
  return sendJson(`/api/admin/barbers/${barberId}/invite`, 'POST');
}

export function deactivateBarber(barberId) {
  return sendJson(`/api/admin/barbers/${barberId}/deactivate`, 'PUT', { confirm: true });
}

export async function fetchSummary(date) {
  const payload = await apiFetch(`/api/admin/summary?date=${date}`);
  return payload.data;
}
