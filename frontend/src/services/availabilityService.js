import { apiFetch, sendJson } from './apiClient';
import { buildDaySlots, readWorkingHours } from '../utils/schedule';

export async function getWorkingHours(barberId) {
  const payload = await apiFetch(`/api/barber-availability/${barberId}`);
  return readWorkingHours(payload.data);
}

/** Horários do dia com a situação de cada um, já dentro do expediente do barbeiro. */
export async function getDaySlots({ barberId, date, serviceIds, hours }) {
  const params = new URLSearchParams({ barberId, date });
  if (serviceIds) params.set('serviceIds', serviceIds);
  const payload = await apiFetch(`/api/available-times?${params}`);
  return buildDaySlots({ day: date, response: payload.data, hours });
}

export async function getBlocks(barberId) {
  const payload = await apiFetch(`/api/unavailabilities/barber/${barberId}`);
  return payload.data || [];
}

export function createBlock(data) {
  return sendJson('/api/unavailabilities', 'POST', data);
}

export function removeBlock(id) {
  return sendJson(`/api/unavailabilities/${id}`, 'DELETE');
}
