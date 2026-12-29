const pool = require('../database');
const Appointment = require('./Appointment');
const Waitlist = require('./Waitlist');

/** Os dados que identificam uma pessoa, em todas as tabelas que os guardam. */
class PersonalData {
  /** Tudo o que há sobre a pessoa além do perfil, inclusive o que ela tirou do histórico. */
  static async collect(userId) {
    const [appointments] = await pool.query(`
      SELECT a.id, a.date, TIME_FORMAT(a.time, '%H:%i') AS time, b.name AS barber,
             ${Appointment.SERVICE_NAMES} AS service, a.price, a.status, a.created_at AS createdAt
      FROM appointments a
      LEFT JOIN users b ON b.id = a.barber_id
      LEFT JOIN services s ON s.id = a.service_id
      WHERE a.user_id = ?
      ORDER BY a.date, a.time, a.id
    `, [userId]);
    const [waitlist] = await pool.query(`
      SELECT w.id, w.date, TIME_FORMAT(w.time, '%H:%i') AS time, b.name AS barber,
             ${Waitlist.SERVICE_NAMES} AS service, w.status, w.created_at AS createdAt
      FROM waitlist_entries w
      LEFT JOIN users b ON b.id = w.barber_id
      LEFT JOIN services s ON s.id = w.service_id
      WHERE w.user_id = ?
      ORDER BY w.id
    `, [userId]);
    const [notifications] = await pool.query(`
      SELECT id, type, title, message, status, created_at AS createdAt
      FROM notifications
      WHERE user_id = ?
      ORDER BY id
    `, [userId]);

    return { appointments, waitlist, notifications };
  }

  /**
   * Apagar o que identifica a pessoa. Os agendamentos continuam, sem nome, para o faturamento
   * @param {Number} userId - ID do usuário
   * @param {Object} connection - Conexão da transação em andamento
   */
  static async erase(userId, connection) {
    for (const table of ['notifications', 'password_resets', 'reminder_preferences']) {
      await connection.query('DELETE FROM ?? WHERE user_id = ?', [table, userId]);
    }
    await connection.query(
      `UPDATE users
       SET name = 'Conta excluída', email = NULL, phone = NULL, password = NULL, active = 0, updated_at = NOW()
       WHERE id = ?`,
      [userId]
    );
  }
}

module.exports = PersonalData;
