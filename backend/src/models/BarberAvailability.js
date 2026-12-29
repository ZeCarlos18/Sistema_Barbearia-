const pool = require('../database');
const AppError = require('../utils/AppError');
const { withTransaction } = require('../utils/withTransaction');
const { parseWorkingHours } = require('../utils/workingHours');

class BarberAvailability {
  /**
   * Trocar os horários de atendimento do barbeiro
   * @param {Number} barberId - ID do barbeiro
   * @param {Object} schedule - {workingHours} ou {availableDays, startTime, endTime}
   * @param {Object} connection - Conexão da transação em andamento, se houver
   */
  static async setSchedule(barberId, schedule, connection) {
    const hours = parseWorkingHours(schedule);

    const save = async (db) => {
      if (!(await this.findBarber(barberId, db))) {
        throw new AppError(404, 'NOT_FOUND', 'Barbeiro não encontrado.');
      }

      await db.query(
        'INSERT INTO barbers (user_id) VALUES (?) ON DUPLICATE KEY UPDATE updated_at = NOW()',
        [barberId]
      );
      await db.query('DELETE FROM barber_working_hours WHERE barber_id = ?', [barberId]);
      if (hours.length === 0) return;

      await db.query(
        'INSERT INTO barber_working_hours (barber_id, weekday, start_time, end_time) VALUES ?',
        [hours.map(({ weekday, startTime, endTime }) => [barberId, weekday, startTime, endTime])]
      );
    };

    await (connection ? save(connection) : withTransaction(save));
  }

  /** Barbeiro com a situação da conta e os horários de atendimento, ou null. */
  static async findBarber(barberId, db = pool) {
    const [barbers] = await db.query(
      "SELECT id, name, active FROM users WHERE id = ? AND role = 'barber'",
      [barberId]
    );
    if (barbers.length === 0) return null;

    const [hours] = await db.query(
      `SELECT weekday, start_time, end_time
       FROM barber_working_hours
       WHERE barber_id = ?
       ORDER BY weekday, start_time`,
      [barberId]
    );
    return { ...barbers[0], working_hours: hours };
  }

  /**
   * Horários de atendimento como a API os mostra: um por dia em workingHours e, nos outros campos,
   * os dias atendidos, a hora em que ele começa mais cedo e a em que termina mais tarde
   */
  static async getSchedule(barberId) {
    const barber = await this.findBarber(barberId);
    if (!barber) return null;

    const { id, name, working_hours: hours } = barber;
    const days = [...new Set(hours.map(({ weekday }) => weekday))];

    return {
      id,
      name,
      available_days: days.length > 0 ? JSON.stringify(days) : null,
      start_time: hours.map((period) => period.start_time).sort()[0] ?? null,
      end_time: hours.map((period) => period.end_time).sort().at(-1) ?? null,
      workingHours: hours.map((period) => ({
        weekday: period.weekday,
        startTime: period.start_time.slice(0, 5),
        endTime: period.end_time.slice(0, 5)
      }))
    };
  }
}

module.exports = BarberAvailability;
