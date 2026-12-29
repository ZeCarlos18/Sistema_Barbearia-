const pool = require('../database');
const Waitlist = require('./Waitlist');

// A oferta da fila traz o prazo para responder; nos demais tipos, os dois campos são nulos
const SELECT_WITH_OFFER = `
  SELECT n.*, ${Waitlist.EXPIRES_AT} AS expires_at
  FROM notifications n
  LEFT JOIN waitlist_entries w ON w.id = n.waitlist_entry_id
`;

class Notification {
  static async create(data, db = pool) {
    const { userId, barberId, type, title, message, relatedAppointmentId, waitlistEntryId, status, channel } = data;

    const [result] = await db.query(
      `INSERT INTO notifications (user_id, barber_id, type, channel, title, message, related_appointment_id, waitlist_entry_id, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      [userId, barberId, type, channel || 'push', title, message, relatedAppointmentId, waitlistEntryId, status || 'unread']
    );

    return {
      id: result.insertId,
      userId,
      barberId,
      type,
      channel: channel || 'push',
      title,
      message,
      relatedAppointmentId,
      status: status || 'unread'
    };
  }

  static async findByUserId(userId) {
    const [rows] = await pool.query(
      `${SELECT_WITH_OFFER} WHERE n.user_id = ? ORDER BY n.created_at DESC`,
      [userId]
    );
    return rows;
  }

  static async findById(id) {
    const [rows] = await pool.query(
      'SELECT * FROM notifications WHERE id = ?',
      [id]
    );
    return rows.length > 0 ? rows[0] : null;
  }

  static async findByAppointmentIdAndType(relatedAppointmentId, type) {
    const [rows] = await pool.query(
      'SELECT * FROM notifications WHERE related_appointment_id = ? AND type = ? LIMIT 1',
      [relatedAppointmentId, type]
    );
    return rows.length > 0 ? rows[0] : null;
  }

  static async findUnread(userId) {
    const [rows] = await pool.query(
      `${SELECT_WITH_OFFER} WHERE n.user_id = ? AND n.status = 'unread' ORDER BY n.created_at DESC`,
      [userId]
    );
    return rows;
  }

  static async markAsRead(id) {
    await pool.query(
      "UPDATE notifications SET status = 'read', updated_at = NOW() WHERE id = ?",
      [id]
    );
    return true;
  }

  /** Apagar os lembretes já enviados de um agendamento. */
  static async deleteReminders(appointmentId, db = pool) {
    await db.query(
      "DELETE FROM notifications WHERE related_appointment_id = ? AND type = 'reminder'",
      [appointmentId]
    );
  }

  static async delete(id) {
    const [result] = await pool.query(
      'DELETE FROM notifications WHERE id = ?',
      [id]
    );
    return result.affectedRows > 0;
  }
}

module.exports = Notification;
