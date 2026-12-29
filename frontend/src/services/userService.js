import { apiFetch, sendJson } from './apiClient';

export async function getProfile() {
  const payload = await apiFetch('/api/users/profile');
  return payload.data || payload.user;
}

export function updateProfile(data) {
  return sendJson('/api/users/profile', 'PUT', data);
}

export async function getReminderPreferences() {
  const payload = await apiFetch('/api/users/profile/preferences');
  return payload.data;
}

export function saveReminderPreferences(data) {
  return sendJson('/api/users/profile/preferences', 'PUT', data);
}

export function deleteAccount(password) {
  return sendJson('/api/users/profile', 'DELETE', { password });
}

export async function exportMyData() {
  const payload = await apiFetch('/api/users/profile/export');
  return payload.data;
}
