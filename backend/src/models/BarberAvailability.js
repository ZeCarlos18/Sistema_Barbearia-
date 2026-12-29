const pool = require('../database');

class BarberAvailability {
  static async setSchedule(barberId, data) {
    const { availableDays, startTime, endTime } = data;

    await pool.query(
      `UPDATE users SET available_days = ?, start_time = ?, end_time = ?, updated_at = NOW()
       WHERE id = ?`,
      [availableDays, startTime, endTime, barberId]
    );
    return true;
  }

  /** Barbeiro com a situação da conta e o horário de atendimento, ou null. */
  static async findBarber(barberId, db = pool) {
    const [rows] = await db.query(
      'SELECT id, active, available_days, start_time, end_time FROM users WHERE id = ? AND role = "barber"',
      [barberId]
    );
    return rows.length > 0 ? rows[0] : null;
  }

  static async getSchedule(barberId) {
    const [rows] = await pool.query(
      'SELECT id, name, available_days, start_time, end_time FROM users WHERE id = ? AND role = "barber"',
      [barberId]
    );
    return rows.length > 0 ? rows[0] : null;
  }
}

module.exports = BarberAvailability;
