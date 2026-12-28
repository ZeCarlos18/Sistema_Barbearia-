import { apiFetch, fetchPage, sendJson } from './apiClient';

/** Do mais distante no futuro ao mais antigo. */
export function getMyAppointments(page) {
  return fetchPage('/api/appointments/my', page);
}

export async function getAppointmentsByDate(date) {
  const payload = await apiFetch(`/api/appointments/date/${date}`);
  return payload.data || [];
}

export async function getBarberSchedule(barberId, date) {
  const payload = await apiFetch(`/api/appointments/schedule/${barberId}/date/${date}`);
  return payload.data?.appointments || [];
}

export async function createAppointment(data) {
  const payload = await sendJson('/api/appointments', 'POST', data);
  return payload.data;
}

export async function createManualAppointment(data) {
  const payload = await sendJson('/api/appointments/manual', 'POST', data);
  return payload.data;
}

export function cancelAppointment(id) {
  return sendJson(`/api/appointments/${id}/cancel`, 'PUT');
}

export function updateAppointmentStatus(id, status) {
  return sendJson(`/api/appointments/${id}/status`, 'PUT', { status });
}

export function rescheduleAppointment(id, { date, time }) {
  return sendJson(`/api/appointments/${id}/reschedule`, 'PATCH', { date, time });
}

export function hideFromHistory(id) {
  return sendJson(`/api/appointments/${id}/history`, 'DELETE');
}
