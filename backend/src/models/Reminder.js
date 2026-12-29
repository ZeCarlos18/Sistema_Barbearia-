const pool = require('../database');

class Reminder {
  /**
   * Lembretes que já podem sair e ainda não saíram
   * @param {String} now - Data e hora da barbearia no formato YYYY-MM-DD HH:MM:SS
   * @param {Number} leadTimeMinutes - Antecedência do lembrete
   * @returns {Array} Um registro por agendamento
   */
  static async findDue(now, leadTimeMinutes) {
    const [rows] = await pool.query(`
      SELECT a.id, a.user_id, a.barber_id, a.date, a.time, b.name AS barber_name, s.name AS service_name
      FROM appointments a
      JOIN users b ON b.id = a.barber_id
      JOIN services s ON s.id = a.service_id
      LEFT JOIN appointment_reminders r ON r.appointment_id = a.id
      WHERE a.status = 'confirmed'
        AND a.date BETWEEN DATE(?) AND DATE(? + INTERVAL ? MINUTE)
        AND TIMESTAMP(a.date, a.time) BETWEEN CAST(? AS DATETIME) AND CAST(? AS DATETIME) + INTERVAL ? MINUTE
        AND r.app_sent_at IS NULL
      ORDER BY a.date, a.time
    `, [now, now, leadTimeMinutes, now, now, leadTimeMinutes]);

    return rows;
  }

  /**
   * Registrar o lembrete no aplicativo, se o agendamento não mudou desde a consulta
   * @returns {Boolean} Se é para enviar
   */
  static async markApp({ id, date, time }, db) {
    const [result] = await db.query(`
      INSERT INTO appointment_reminders (appointment_id, app_sent_at)
      SELECT id, NOW() FROM appointments
      WHERE id = ? AND status = 'confirmed' AND date = ? AND time = ?
      ON DUPLICATE KEY UPDATE app_sent_at = NOW()
    `, [id, date, time]);

    return result.affectedRows > 0;
  }

  /** Esquecer o que foi enviado: o agendamento mudou de horário e ganha outro lembrete. */
  static async clear(appointmentId, db) {
    await db.query("DELETE FROM notifications WHERE related_appointment_id = ? AND type = 'reminder'", [appointmentId]);
    await db.query('DELETE FROM appointment_reminders WHERE appointment_id = ?', [appointmentId]);
  }
}

module.exports = Reminder;
