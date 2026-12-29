const pool = require('../database');
const Appointment = require('./Appointment');
const { blockPeriod, blocksTime, toTime } = require('../utils/scheduleHelper');

class Unavailability {
  static async create(data, db = pool) {
    const { barberId, startDate, endDate, startTime, endTime, reason, action } = data;

    const [result] = await db.query(
      `INSERT INTO unavailabilities (barber_id, start_date, end_date, start_time, end_time, reason, action, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      [barberId, startDate, endDate, startTime, endTime, reason, action]
    );

    return {
      id: result.insertId,
      barberId,
      startDate,
      endDate,
      startTime,
      endTime,
      reason,
      action
    };
  }

  static async findById(id) {
    const [rows] = await pool.query(
      'SELECT * FROM unavailabilities WHERE id = ?',
      [id]
    );
    return rows.length > 0 ? rows[0] : null;
  }

  static async findByBarberId(barberId) {
    try {
      const [rows] = await pool.query(
        'SELECT * FROM unavailabilities WHERE barber_id = ? ORDER BY start_date DESC, start_time DESC',
        [barberId]
      );
      return rows;
    } catch (error) {
      if (error.code === 'ER_NO_SUCH_TABLE') {
        return [];
      }

      throw error;
    }
  }

  /** Agendamentos que acontecem, no todo ou em parte, dentro do período de um bloqueio. */
  static async findConflictingAppointments(barberId, startDate, endDate, startTime, endTime, db = pool) {
    const { start, end } = blockPeriod({ start_time: startTime, end_time: endTime });

    const [rows] = await db.query(`
      SELECT a.id, a.user_id, a.date, a.time, u.name as user_name, u.email as user_email, s.name as service_name
      FROM appointments a
      LEFT JOIN users u ON a.user_id = u.id
      LEFT JOIN services s ON a.service_id = s.id
      WHERE a.barber_id = ? AND a.status IN ('confirmed', 'completed')
        AND a.date BETWEEN ? AND ?
        AND a.time < TIME(?) AND ${Appointment.END_TIME} > TIME(?)
    `, [barberId, startDate, endDate, toTime(end), toTime(start)]);

    return rows;
  }

  static async update(id, data) {
    const { startDate, endDate, startTime, endTime, reason, action } = data;

    await pool.query(
      `UPDATE unavailabilities SET start_date = ?, end_date = ?, start_time = ?, end_time = ?, reason = ?, action = ?, updated_at = NOW()
       WHERE id = ?`,
      [startDate, endDate, startTime, endTime, reason, action, id]
    );

    return await this.findById(id);
  }

  static async delete(id) {
    const [result] = await pool.query(
      'DELETE FROM unavailabilities WHERE id = ?',
      [id]
    );
    return result.affectedRows > 0;
  }

  /** Bloqueios do barbeiro que valem na data e, se `time` vier, que cobrem esse horário. */
  static async findActiveUnavailabilities(barberId, date, time = null, db = pool) {
    const [rows] = await db.query(
      'SELECT * FROM unavailabilities WHERE barber_id = ? AND start_date <= ? AND end_date >= ?',
      [barberId, date, date]
    );
    return time ? rows.filter((block) => blocksTime(block, time)) : rows;
  }
}

module.exports = Unavailability;
