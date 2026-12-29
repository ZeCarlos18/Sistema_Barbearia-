import { apiFetch, fetchPage, sendJson } from './apiClient';

export function getNotifications(page) {
  return fetchPage('/api/notifications', page);
}

export async function getUnreadCount() {
  const payload = await apiFetch('/api/notifications/unread');
  return payload.unreadCount ?? payload.data?.length ?? 0;
}

export function markNotificationAsRead(id) {
  return sendJson(`/api/notifications/${id}/read`, 'PUT');
}

export function deleteNotification(id) {
  return sendJson(`/api/notifications/${id}`, 'DELETE');
}
