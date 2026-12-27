const pool = require('../database');

class Notification {
  static async create(data, db = pool) {
    const { userId, barberId, type, title, message, relatedAppointmentId, status, channel } = data;

    const [result] = await db.query(
      `INSERT INTO notifications (user_id, barber_id, type, channel, title, message, related_appointment_id, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      [userId, barberId, type, channel || 'push', title, message, relatedAppointmentId, status || 'unread']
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
      'SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC',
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
      "SELECT * FROM notifications WHERE user_id = ? AND status = 'unread' ORDER BY created_at DESC",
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

  static async delete(id) {
    const [result] = await pool.query(
      'DELETE FROM notifications WHERE id = ?',
      [id]
    );
    return result.affectedRows > 0;
  }
}

module.exports = Notification;
