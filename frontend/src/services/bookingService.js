import { apiFetch } from './apiClient';

export async function getServices() {
  const payload = await apiFetch('/api/services');
  return payload.data || [];
}

export async function getBarbers() {
  const payload = await apiFetch('/api/users/barbers');
  return payload.data || [];
}
