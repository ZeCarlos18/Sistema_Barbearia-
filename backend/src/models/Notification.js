const pool = require('../database');
const Waitlist = require('./Waitlist');
const { findPage } = require('../utils/pagination');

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

  /**
   * Buscar as notificações de uma pessoa, da mais nova para a mais antiga
   * @param {Number} userId - ID do usuário
   * @param {Object} page - Página pedida, como em parsePage
   * @returns {Object} { data, meta }, como em findPage
   */
  static findByUserId(userId, page) {
    return findPage({
      sql: `${SELECT_WITH_OFFER} WHERE n.user_id = ? ORDER BY n.created_at DESC, n.id DESC`,
      count: 'SELECT COUNT(*) AS total FROM notifications WHERE user_id = ?',
      params: [userId]
    }, page);
  }

  static async findById(id) {
    const [rows] = await pool.query(
      'SELECT * FROM notifications WHERE id = ?',
      [id]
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

  /** Apagar as notificações criadas há mais de `days` dias. */
  static async deleteOlderThan(days) {
    await pool.query('DELETE FROM notifications WHERE created_at < DATE_SUB(NOW(), INTERVAL ? DAY)', [days]);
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
