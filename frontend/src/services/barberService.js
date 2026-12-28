import { apiFetch } from './apiClient';

export async function getBarberDashboard(barberId) {
  const payload = await apiFetch(`/api/barber/${barberId}/dashboard`);
  return payload.data;
}
