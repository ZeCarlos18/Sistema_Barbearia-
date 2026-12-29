const pool = require('../database');
const { toMinutes, toTime } = require('../utils/scheduleHelper');

class Appointment {
  // Fim do atendimento. Os registros anteriores a end_time usam a duração do serviço.
  static END_TIME = 'COALESCE(a.end_time, ADDTIME(a.time, SEC_TO_TIME(s.duration * 60)))';

  /**
   * Criar novo agendamento
   * @param {Object} appointmentData - Dados do agendamento {userId, barberId, service, date, time}
   * @param {Object} db - Conexão da transação em andamento (padrão: pool)
   * @returns {Object} Dados do agendamento criado
   */
  static async create(appointmentData, db = pool) {
    const { userId, barberId, service, date, time } = appointmentData;
    const { id: serviceId, price } = service;
    const endTime = toTime(toMinutes(time) + service.duration);

    const [result] = await db.query(
      "INSERT INTO appointments (user_id, barber_id, service_id, price, date, time, end_time, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'confirmed', NOW(), NOW())",
      [userId, barberId, serviceId, price, date, time, endTime]
    );

    return {
      id: result.insertId,
      userId,
      barberId,
      serviceId,
      price,
      date,
      time,
      endTime,
      status: 'confirmed',
      createdAt: new Date()
    };
  }

  /**
   * Buscar todos os agendamentos
   * @returns {Array} Lista de agendamentos
   */
  static async findAll() {
    const [rows] = await pool.query(`
      SELECT a.*, u.name as user_name, u.email as user_email,
              b.name as barber_name, s.name as service_name
      FROM appointments a
      LEFT JOIN users u ON a.user_id = u.id
      LEFT JOIN users b ON a.barber_id = b.id
      LEFT JOIN services s ON a.service_id = s.id
      ORDER BY a.date DESC, a.time DESC
    `);

    return rows;
  }

  /**
   * Buscar agendamento por ID
   * @param {Number} id - ID do agendamento
   * @param {Object} db - Conexão da transação em andamento (padrão: pool)
   * @returns {Object} Dados do agendamento ou null
   */
  static async findById(id, db = pool) {
    const [rows] = await db.query(`
      SELECT a.*, u.name as user_name, u.email as user_email,
              b.name as barber_name, s.name as service_name
      FROM appointments a
      LEFT JOIN users u ON a.user_id = u.id
      LEFT JOIN users b ON a.barber_id = b.id
      LEFT JOIN services s ON a.service_id = s.id
      WHERE a.id = ?
    `, [id]);

    return rows.length > 0 ? rows[0] : null;
  }

  /**
   * Buscar agendamentos por usuário
   * @param {Number} userId - ID do usuário
   * @returns {Array} Lista de agendamentos do usuário
   */
  static async findByUserId(userId) {
    const [rows] = await pool.query(`
      SELECT a.*, b.name as barber_name, s.name as service_name, s.duration
      FROM appointments a
      LEFT JOIN users b ON a.barber_id = b.id
      LEFT JOIN services s ON a.service_id = s.id
      WHERE a.user_id = ?
        AND (a.hidden_from_history IS NULL OR a.hidden_from_history = 0)
      ORDER BY a.date DESC, a.time DESC
    `, [userId]);

    return rows;
  }

  /**
   * Buscar agendamentos por barbeiro
   * @param {Number} barberId - ID do barbeiro
   * @returns {Array} Lista de agendamentos do barbeiro
   */
  static async findByBarberId(barberId) {
    const [rows] = await pool.query(`
      SELECT a.*, s.price as service_price, u.name as user_name, u.email as user_email, s.name as service_name
      FROM appointments a
      LEFT JOIN users u ON a.user_id = u.id
      LEFT JOIN services s ON a.service_id = s.id
      WHERE a.barber_id = ?
      ORDER BY a.date DESC, a.time DESC
    `, [barberId]);

    return rows;
  }

  /**
   * Buscar agendamentos confirmados dentro de um intervalo de data/hora
   * @param {String} startDateTime - Data/hora inicial no formato YYYY-MM-DD HH:mm:ss
   * @param {String} endDateTime - Data/hora final no formato YYYY-MM-DD HH:mm:ss
   * @returns {Array} Lista de agendamentos confirmados
   */
  static async findConfirmedBetween(startDateTime, endDateTime) {
    const [rows] = await pool.query(`
      SELECT a.*, u.name as user_name, u.email as user_email, b.name as barber_name, s.name as service_name, s.duration as service_duration
      FROM appointments a
      LEFT JOIN users u ON a.user_id = u.id
      LEFT JOIN users b ON a.barber_id = b.id
      LEFT JOIN services s ON a.service_id = s.id
      WHERE a.status = 'confirmed'
        AND STR_TO_DATE(CONCAT(a.date, ' ', a.time), '%Y-%m-%d %H:%i:%s') BETWEEN ? AND ?
      ORDER BY a.date ASC, a.time ASC
    `, [startDateTime, endDateTime]);

    return rows;
  }

  /**
   * Buscar os períodos do dia já tomados por agendamentos de um barbeiro
   * @param {Number} barberId - ID do barbeiro
   * @param {String} date - Data no formato YYYY-MM-DD
   * @param {Object} db - Conexão da transação em andamento (padrão: pool)
   * @returns {Array} Lista de { start_time, end_time }
   */
  static async findBusyPeriods(barberId, date, db = pool) {
    const [rows] = await db.query(`
      SELECT a.time AS start_time, ${Appointment.END_TIME} AS end_time
      FROM appointments a
      JOIN services s ON a.service_id = s.id
      WHERE a.barber_id = ? AND a.date = ? AND a.status IN ('pending', 'confirmed', 'completed')
    `, [barberId, date]);

    return rows;
  }

  /**
   * Buscar horários ocupados por barbeiro em uma data específica
   * Considera apenas agendamentos confirmados ou completados
   * @param {Number} barberId - ID do barbeiro
   * @param {String} date - Data no formato YYYY-MM-DD
   * @returns {Array} Lista de horários ocupados
   */
  static async getOccupiedTimes(barberId, date) {
    try {
      const [rows] = await pool.query(
        "SELECT time FROM appointments WHERE barber_id = ? AND date = ? AND status IN ('confirmed', 'completed')",
        [barberId, date]
      );

      // Normalizar formato do horário 
      return rows.map(row => {
        const time = row.time;
        if (typeof time === 'string') {
          return time.substring(0, 5); 
        }
        // Se for objeto Date do MySQL
        const hours = String(time.getHours()).padStart(2, '0');
        const minutes = String(time.getMinutes()).padStart(2, '0');
        return `${hours}:${minutes}`;
      });
    } catch (error) {
      if (error.code === 'ER_NO_SUCH_TABLE' || error.code === 'ER_BAD_TABLE_ERROR') {
        return [];
      }

      throw error;
    }
  }

  /**
   * Buscar agendamentos por data
   * @param {String} date - Data no formato YYYY-MM-DD
   * @returns {Array} Lista de agendamentos na data
   */
  static async findByDate(date) {
    const [rows] = await pool.query(`
      SELECT a.*, u.name as user_name, u.email as user_email,
              b.name as barber_name, s.name as service_name
      FROM appointments a
      LEFT JOIN users u ON a.user_id = u.id
      LEFT JOIN users b ON a.barber_id = b.id
      LEFT JOIN services s ON a.service_id = s.id
      WHERE a.date = ?
      ORDER BY a.time ASC
    `, [date]);

    return rows;
  }

  /**
   * Buscar agendamentos de um usuário em uma data específica
   * @param {Number} userId - ID do usuário
   * @param {String} date - Data no formato YYYY-MM-DD
   * @returns {Array} Lista de agendamentos do usuário na data
   */
  static async findByUserAndDate(userId, date) {
    const [rows] = await pool.query(`
      SELECT a.*, b.name as barber_name, s.name as service_name
      FROM appointments a
      LEFT JOIN users b ON a.barber_id = b.id
      LEFT JOIN services s ON a.service_id = s.id
      WHERE a.user_id = ? AND a.date = ?
      ORDER BY a.time ASC
    `, [userId, date]);

    return rows;
  }

  /**
   * Buscar agendamentos passados e futuros do usuário
   * Seguindo RF23 - Visualizar Agendamentos Futuros e Passados
   * @param {Number} userId - ID do usuário
   * @returns {Object} { past: [], future: [] } agendamentos organizados por tipo
   */
  static async findPastAndFutureByUserId(userId) {
    const [rows] = await pool.query(`
      SELECT a.*, b.name as barber_name, s.name as service_name
      FROM appointments a
      LEFT JOIN users b ON a.barber_id = b.id
      LEFT JOIN services s ON a.service_id = s.id
      WHERE a.user_id = ?
        AND a.status IN ('confirmed', 'completed', 'cancelled')
        AND (a.hidden_from_history IS NULL OR a.hidden_from_history = 0)
      ORDER BY a.date ASC, a.time ASC
    `, [userId]);

    const now = new Date();
    now.setHours(0, 0, 0, 0);

    const past = [];
    const future = [];

    rows.forEach(appointment => {
      const appointmentDate = new Date(appointment.date);
      appointmentDate.setHours(0, 0, 0, 0);

      if (appointmentDate < now || (appointmentDate.getTime() === now.getTime() && appointment.time < new Date().toTimeString().slice(0, 5))) {
        past.push(appointment);
      } else {
        future.push(appointment);
      }
    });

    return {
      past: past.reverse(), // Mostrar mais recentes primeiro nos passados
      future: future
    };
  }

  /**
   * Atualizar status do agendamento
   * @param {Number} id - ID do agendamento
   * @param {String} status - Novo status
   * @param {Object} db - Conexão da transação em andamento (padrão: pool)
   * @returns {Object} Dados do agendamento atualizado
   */
  static async updateStatus(id, status, db = pool) {
    const [result] = await db.query(
      'UPDATE appointments SET status = ?, updated_at = NOW() WHERE id = ?',
      [status, id]
    );

    if (result.affectedRows === 0) {
      return null;
    }

    return await this.findById(id, db);
  }

  /**
   * Cancelar agendamento
   * @param {Number} id - ID do agendamento
   * @returns {Boolean} True se cancelado com sucesso
   */
  static async cancel(id) {
    return await this.updateStatus(id, 'cancelled');
  }

  /**
   * Ocultar um corte do histórico do usuário (RF28)
   * Não remove o registro administrativo: apenas marca hidden_from_history = 1,
   * o que faz o agendamento deixar de aparecer em findByUserId / findPastAndFutureByUserId.
   * Só é permitido para agendamentos do próprio usuário com status "completed" ou "cancelled".
   * @param {Number} id - ID do agendamento
   * @param {Number} userId - ID do usuário dono do agendamento
   * @returns {Boolean} True se ocultado com sucesso
   */
  static async hideFromHistory(id, userId) {
    const [result] = await pool.query(
      `UPDATE appointments
       SET hidden_from_history = 1, updated_at = NOW()
       WHERE id = ? AND user_id = ? AND status IN ('completed', 'cancelled')`,
      [id, userId]
    );

    return result.affectedRows > 0;
  }

  /**
   * Deletar agendamento
   * @param {Number} id - ID do agendamento
   * @returns {Boolean} True se deletado com sucesso
   */
  static async delete(id) {
    const [result] = await pool.query(
      'DELETE FROM appointments WHERE id = ?',
      [id]
    );

    return result.affectedRows > 0;
  }

  static async findByBarberAndDate(barberId, date) {
    const [rows] = await pool.query(`
      SELECT a.*, s.price as service_price, u.name as user_name, u.phone as user_phone, u.email as user_email,
             s.name as service_name, s.duration as service_duration
      FROM appointments a
      LEFT JOIN users u ON a.user_id = u.id
      LEFT JOIN services s ON a.service_id = s.id
      WHERE a.barber_id = ? AND a.date = ? AND a.status = 'confirmed'
      ORDER BY a.time ASC
    `, [barberId, date]);
    return rows;
  }

  static async findByBarberDateRange(barberId, startDate, endDate) {
    const [rows] = await pool.query(`
      SELECT a.*, s.price as service_price, u.name as user_name, u.phone as user_phone, u.email as user_email,
             s.name as service_name, s.duration as service_duration
      FROM appointments a
      LEFT JOIN users u ON a.user_id = u.id
      LEFT JOIN services s ON a.service_id = s.id
      WHERE a.barber_id = ? AND a.date BETWEEN ? AND ? AND a.status = 'confirmed'
      ORDER BY a.date ASC, a.time ASC
    `, [barberId, startDate, endDate]);
    return rows;
  }
}

module.exports = Appointment;
