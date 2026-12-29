const pool = require('../database');
const AppError = require('../utils/AppError');
const { toMinutes, toTime } = require('../utils/scheduleHelper');
const { findPage } = require('../utils/pagination');
const { shopNow } = require('../utils/shopTime');

/** O banco recusa dois atendimentos ativos do mesmo barbeiro no mesmo horário. */
const rejectTakenSlot = (error) => {
  if (error.code === 'ER_DUP_ENTRY') throw new AppError(409, 'SLOT_TAKEN', 'Este horário já está ocupado.');
  throw error;
};

class Appointment {
  // Fim do atendimento. Os registros anteriores a end_time usam a duração do serviço.
  static END_TIME = 'COALESCE(a.end_time, ADDTIME(a.time, SEC_TO_TIME(s.duration * 60)))';

  // Totais por situação e o faturado, para qualquer consulta que agrupe agendamentos em "a"
  static TOTALS = `
    COUNT(a.id) AS total,
    COALESCE(SUM(a.status = 'completed'), 0) AS completed,
    COALESCE(SUM(a.status = 'confirmed'), 0) AS confirmed,
    COALESCE(SUM(a.status = 'pending'), 0) AS pending,
    COALESCE(SUM(a.status = 'cancelled'), 0) AS cancelled,
    COALESCE(SUM(IF(a.status = 'completed', a.price, 0)), 0) AS billed
  `;

  static SELECT_FOR_BARBER = `
    SELECT a.*, s.price as service_price, u.name as user_name, u.email as user_email, s.name as service_name
    FROM appointments a
    LEFT JOIN users u ON a.user_id = u.id
    LEFT JOIN services s ON a.service_id = s.id
  `;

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
    ).catch(rejectTakenSlot);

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
   * @param {Object} page - Página pedida, como em parsePage
   * @returns {Object} { data, meta }, como em findPage
   */
  static findAll(page) {
    const sql = `
      SELECT a.*, u.name as user_name, u.email as user_email,
              b.name as barber_name, s.name as service_name
      FROM appointments a
      LEFT JOIN users u ON a.user_id = u.id
      LEFT JOIN users b ON a.barber_id = b.id
      LEFT JOIN services s ON a.service_id = s.id
      ORDER BY a.date DESC, a.time DESC, a.id DESC
    `;

    return findPage({ sql, count: 'SELECT COUNT(*) AS total FROM appointments' }, page);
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
              b.name as barber_name, s.name as service_name, s.duration as service_duration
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
   * @param {Object} page - Página pedida, como em parsePage
   * @returns {Object} { data, meta }, como em findPage
   */
  static findByUserId(userId, page) {
    const where = 'WHERE a.user_id = ? AND (a.hidden_from_history IS NULL OR a.hidden_from_history = 0)';
    const sql = `
      SELECT a.*, b.name as barber_name, s.name as service_name, s.duration
      FROM appointments a
      LEFT JOIN users b ON a.barber_id = b.id
      LEFT JOIN services s ON a.service_id = s.id
      ${where}
      ORDER BY a.date DESC, a.time DESC, a.id DESC
    `;

    return findPage({ sql, count: `SELECT COUNT(*) AS total FROM appointments a ${where}`, params: [userId] }, page);
  }

  /**
   * Buscar agendamentos por barbeiro
   * @param {Number} barberId - ID do barbeiro
   * @returns {Array} Lista de agendamentos do barbeiro
   */
  static async findByBarberId(barberId) {
    const [rows] = await pool.query(`
      ${Appointment.SELECT_FOR_BARBER}
      WHERE a.barber_id = ?
      ORDER BY a.date DESC, a.time DESC
    `, [barberId]);

    return rows;
  }

  /** O que summarizeBilling precisa dos agendamentos de um dia, de todos os barbeiros. */
  static async findForBilling(date) {
    const [rows] = await pool.query(
      'SELECT barber_id, date, time, status, price FROM appointments WHERE date = ?',
      [date]
    );

    return rows;
  }

  /** Agendamentos não cancelados de um barbeiro num dia. */
  static async findBarberDay(barberId, date) {
    const [rows] = await pool.query(`
      ${Appointment.SELECT_FOR_BARBER}
      WHERE a.barber_id = ? AND a.date = ? AND a.status <> 'cancelled'
      ORDER BY a.time DESC
    `, [barberId, date]);

    return rows;
  }

  /**
   * Buscar os próximos agendamentos não cancelados de um barbeiro
   * @param {Number} barberId - ID do barbeiro
   * @param {Object} from - { date, time } a partir de quando
   * @param {Number} limit - Quantos trazer
   * @returns {Array} Do primeiro a acontecer ao último
   */
  static async findNextOfBarber(barberId, { date, time }, limit) {
    const [rows] = await pool.query(`
      ${Appointment.SELECT_FOR_BARBER}
      WHERE a.barber_id = ? AND a.status <> 'cancelled'
        AND (a.date > ? OR (a.date = ? AND a.time >= ?))
      ORDER BY a.date ASC, a.time ASC
      LIMIT ?
    `, [barberId, date, date, time, limit]);

    return rows;
  }

  /** Agendamentos marcados de um cliente que ainda não começaram, a partir de { date, time }. */
  static async findNextOfClient(userId, { date, time }, db = pool) {
    const [rows] = await db.query(`
      SELECT id, barber_id, date, time
      FROM appointments
      WHERE user_id = ? AND status IN ('pending', 'confirmed')
        AND (date > ? OR (date = ? AND time > ?))
    `, [userId, date, date, time]);

    return rows;
  }

  /** Totais de um barbeiro: { total, completed, confirmed, pending, cancelled, billed }. */
  static async countOfBarber(barberId) {
    const [[totals]] = await pool.query(
      `SELECT ${Appointment.TOTALS} FROM appointments a WHERE a.barber_id = ?`,
      [barberId]
    );

    return totals;
  }

  /** Atendimentos concluídos de um barbeiro, por dia: [{ date, cuts, billed }]. */
  static async findCompletedByDay(barberId) {
    const [rows] = await pool.query(`
      SELECT date, COUNT(*) AS cuts, SUM(price) AS billed
      FROM appointments
      WHERE barber_id = ? AND status = 'completed'
      GROUP BY date
      ORDER BY date
    `, [barberId]);

    return rows;
  }

  /**
   * Buscar os períodos do dia já tomados por agendamentos de um barbeiro
   * @param {Number} barberId - ID do barbeiro
   * @param {String} date - Data no formato YYYY-MM-DD
   * @param {Object} db - Conexão da transação em andamento (padrão: pool)
   * @returns {Array} Lista de { id, start_time, end_time }
   */
  static async findBusyPeriods(barberId, date, db = pool) {
    const [rows] = await db.query(`
      SELECT a.id, a.time AS start_time, ${Appointment.END_TIME} AS end_time
      FROM appointments a
      JOIN services s ON a.service_id = s.id
      WHERE a.barber_id = ? AND a.date = ? AND a.status IN ('pending', 'confirmed', 'completed')
    `, [barberId, date]);

    return rows;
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
   * @param {Object} db - Conexão da transação em andamento (padrão: pool)
   * @returns {Array} Lista de agendamentos do usuário na data
   */
  static async findByUserAndDate(userId, date, db = pool) {
    const [rows] = await db.query(`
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
        AND a.status IN ('confirmed', 'completed', 'cancelled', 'no_show')
        AND (a.hidden_from_history IS NULL OR a.hidden_from_history = 0)
      ORDER BY a.date ASC, a.time ASC
    `, [userId]);

    const now = shopNow();
    const past = [];
    const future = [];

    rows.forEach(appointment => {
      if (appointment.date < now.date || (appointment.date === now.date && appointment.time < now.time)) {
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
    ).catch(rejectTakenSlot);

    if (result.affectedRows === 0) {
      return null;
    }

    return await this.findById(id, db);
  }

  /**
   * Mudar a data e a hora de um agendamento
   * @param {Number} id - ID do agendamento
   * @param {Object} period - {date, time, endTime}
   * @param {Object} db - Conexão da transação em andamento (padrão: pool)
   * @returns {Object} Dados do agendamento atualizado
   */
  static async reschedule(id, { date, time, endTime }, db = pool) {
    await db.query(
      'UPDATE appointments SET date = ?, time = ?, end_time = ?, updated_at = NOW() WHERE id = ?',
      [date, time, endTime, id]
    ).catch(rejectTakenSlot);

    return this.findById(id, db);
  }

  /** Diz se o banco já aceita o status de falta (no_show). */
  static async supportsNoShow() {
    const [[column]] = await pool.query("SHOW COLUMNS FROM appointments LIKE 'status'");
    return column.Type.includes("'no_show'");
  }

  /**
   * Concluir os agendamentos confirmados que terminaram até um momento
   * @param {String} limit - Data e hora no formato YYYY-MM-DD HH:MM:SS
   * @returns {Number} Quantos foram concluídos
   */
  static async completeFinishedBefore(limit) {
    const [result] = await pool.query(`
      UPDATE appointments a
      JOIN services s ON a.service_id = s.id
      SET a.status = 'completed', a.updated_at = NOW()
      WHERE a.status = 'confirmed' AND ADDTIME(TIMESTAMP(a.date), ${Appointment.END_TIME}) <= ?
    `, [limit]);

    return result.affectedRows;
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
