import { isPast, toTime } from '../utils/dateUtils';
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

/** Os horários com fila de cada barbeiro num dia. */
export function getQueues(barbers, date) {
  return Promise.all(
    barbers.map(async (barber) => ({ barber, slots: await getWaitlistSlots(barber.id, date) })),
  );
}

/** A próxima fila do dia entre os barbeiros, com quem está nela, ou null. */
export async function getNextQueue(barbers, date) {
  const queues = await getQueues(barbers, date);
  const [next] = queues
    .flatMap(({ barber, slots }) => slots.map((slot) => ({ barber, time: toTime(slot.time) })))
    .filter(({ time }) => !isPast(date, time))
    .sort((a, b) => a.time.localeCompare(b.time));
  if (!next) return null;
  const { entries } = await getSlotQueue(next.barber.id, date, next.time);
  return { ...next, entries };
}

/** Grava a ordem na sequência recebida e a aplica à fila. */
export async function saveQueueOrder(barberId, date, time, entries) {
  const positions = entries.map((entry, index) => ({ id: entry.id, position: index + 1 }));
  await sendJson(`${slotPath(barberId, date, time)}/reorder`, 'POST', { positions });
  return sendJson(`${slotPath(barberId, date, time)}/confirm-reorder`, 'POST');
}
