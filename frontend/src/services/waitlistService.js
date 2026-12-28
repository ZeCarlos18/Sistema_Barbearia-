import { apiFetch, sendJson } from './apiClient';

export async function getMyWaitlist() {
  const payload = await apiFetch('/api/waitlist/my');
  return payload.data || [];
}

export async function getQueuePosition(id) {
  const payload = await apiFetch(`/api/waitlist/${id}/position`);
  return payload.data?.position;
}

export async function joinWaitlist(data) {
  const payload = await sendJson('/api/waitlist', 'POST', data);
  return payload.data;
}

export function acceptOffer(id) {
  return sendJson(`/api/waitlist/${id}/accept`, 'PUT');
}

export function refuseOffer(id) {
  return sendJson(`/api/waitlist/${id}/refuse`, 'PUT');
}

export function leaveWaitlist(id) {
  return sendJson(`/api/waitlist/${id}/cancel`, 'PUT');
}

const slotPath = (barberId, date, time) =>
  `/api/waitlist/barber/${barberId}/date/${date}/time/${time}`;

export async function getWaitlistSlots(barberId, date) {
  const payload = await apiFetch(`/api/waitlist/barber/${barberId}/date/${date}/slots`);
  return payload.data || [];
}

export async function getSlotQueue(barberId, date, time) {
  const payload = await apiFetch(slotPath(barberId, date, time));
  return payload.data;
}

/** Grava a ordem na sequência recebida e a aplica à fila. */
export async function saveQueueOrder(barberId, date, time, entries) {
  const positions = entries.map((entry, index) => ({ id: entry.id, position: index + 1 }));
  await sendJson(`${slotPath(barberId, date, time)}/reorder`, 'POST', { positions });
  return sendJson(`${slotPath(barberId, date, time)}/confirm-reorder`, 'POST');
}
