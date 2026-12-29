const pool = require('../database');
const Appointment = require('./Appointment');

// Um e-mail que falhou é tentado de novo depois do intervalo, até o limite de tentativas
const EMAIL_ATTEMPTS = 5;
const EMAIL_RETRY_MINUTES = 5;

class Reminder {
  /**
   * Lembretes que já podem sair e ainda não saíram, pela preferência de cada cliente
   * @param {String} now - Data e hora da barbearia no formato YYYY-MM-DD HH:MM:SS
   * @param {Object} defaults - Preferências de quem nunca salvou
   * @returns {Array} Um registro por agendamento; app_due e email_due dizem o que enviar
   */
  static async findDue(now, defaults) {
    const [rows] = await pool.query(`
      SELECT a.id, a.user_id, a.barber_id, a.date, a.time,
             u.name AS user_name, u.email AS user_email, b.name AS barber_name,
             ${Appointment.SERVICE_NAMES} AS service_name,
             COALESCE(p.app_reminder, ?) AND r.app_sent_at IS NULL AS app_due,
             COALESCE(p.email_reminder, ?) AND u.email IS NOT NULL AND r.email_sent_at IS NULL
               AND COALESCE(r.email_attempts, 0) < ${EMAIL_ATTEMPTS}
               AND (r.email_tried_at IS NULL OR r.email_tried_at <= NOW() - INTERVAL ${EMAIL_RETRY_MINUTES} MINUTE)
               AS email_due
      FROM appointments a
      JOIN users u ON u.id = a.user_id
      JOIN users b ON b.id = a.barber_id
      JOIN services s ON s.id = a.service_id
      LEFT JOIN reminder_preferences p ON p.user_id = a.user_id
      LEFT JOIN appointment_reminders r ON r.appointment_id = a.id
      WHERE a.status = 'confirmed'
        AND a.date BETWEEN DATE(?) AND DATE(?) + INTERVAL 1 DAY
        AND TIMESTAMP(a.date, a.time) BETWEEN CAST(? AS DATETIME)
          AND CAST(? AS DATETIME) + INTERVAL COALESCE(p.lead_time_minutes, ?) MINUTE
      HAVING app_due OR email_due
      ORDER BY a.date, a.time
    `, [defaults.appReminder, defaults.emailReminder, now, now, now, now, defaults.leadTimeMinutes]);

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

  /**
   * Registrar uma tentativa de e-mail, se o agendamento não mudou desde a consulta
   * @returns {Boolean} Se é para enviar
   */
  static async startEmail({ id, date, time }) {
    const [result] = await pool.query(`
      INSERT INTO appointment_reminders (appointment_id, email_attempts, email_tried_at)
      SELECT id, 1, NOW() FROM appointments
      WHERE id = ? AND status = 'confirmed' AND date = ? AND time = ?
      ON DUPLICATE KEY UPDATE email_attempts = email_attempts + 1, email_tried_at = NOW()
    `, [id, date, time]);

    return result.affectedRows > 0;
  }

  static async finishEmail({ id }) {
    await pool.query('UPDATE appointment_reminders SET email_sent_at = NOW() WHERE appointment_id = ?', [id]);
  }

  /** Esquecer o que foi enviado: o agendamento mudou de horário e ganha outro lembrete. */
  static async clear(appointmentId, db) {
    await db.query("DELETE FROM notifications WHERE related_appointment_id = ? AND type = 'reminder'", [appointmentId]);
    await db.query('DELETE FROM appointment_reminders WHERE appointment_id = ?', [appointmentId]);
  }
}

module.exports = Reminder;
