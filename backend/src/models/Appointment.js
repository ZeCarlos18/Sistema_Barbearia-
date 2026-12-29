const pool = require('../database');
const BookedServices = require('./BookedServices');
const AppError = require('../utils/AppError');
const { toMinutes, toTime } = require('../utils/scheduleHelper');
const { findPage } = require('../utils/pagination');
const { shopNow } = require('../utils/shopTime');

/** O banco recusa dois atendimentos ativos do mesmo barbeiro no mesmo horário. */
const rejectTakenSlot = (error) => {
  if (error.code === 'ER_DUP_ENTRY') throw new AppError(409, 'SLOT_TAKEN', 'Este horário já está ocupado.');
  throw error;
};

const booked = new BookedServices({ table: 'appointment_extra_services', key: 'appointment_id', record: 'a' });

/** Buscar agendamentos em uma consulta que traga SERVICES. */
async function findRows(sql, params, db = pool) {
  const [rows] = await db.query(sql, params);
  return BookedServices.read(rows);
}

/** O mesmo, para uma lista que pode vir por página, como em findPage. */
async function findRowsPage(list, page) {
  const { data, ...rest } = await findPage(list, page);
  return { data: BookedServices.read(data), ...rest };
}

/** Períodos de um dia tomados na agenda de quem está em `column` (barber_id ou user_id). */
async function findBusy(column, id, date, db) {
  const [rows] = await db.query(`
    SELECT a.id, a.time AS start_time, ${Appointment.END_TIME} AS end_time
    FROM appointments a
    JOIN services s ON a.service_id = s.id
    WHERE a.${column} = ? AND a.date = ? AND a.status IN ('pending', 'confirmed', 'completed')
  `, [id, date]);

  return rows;
}

class Appointment {
  // Fim do atendimento. Os registros anteriores a end_time usam a duração do serviço.
  static END_TIME = 'COALESCE(a.end_time, ADDTIME(a.time, SEC_TO_TIME(s.duration * 60)))';

  // Duração reservada na agenda, em minutos
  static DURATION = 'COALESCE(TIME_TO_SEC(TIMEDIFF(a.end_time, a.time)) DIV 60, s.duration)';

  // Os serviços do agendamento "a", que precisa vir junto do primeiro deles, em "s"
  static SERVICE_NAMES = booked.NAMES;
  static SERVICES = `
    ${booked.NAMES} AS service_name, ${booked.IDS} AS service_ids, ${Appointment.DURATION} AS service_duration
  `;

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
    SELECT a.*, s.price as service_price, u.name as user_name, u.email as user_email, ${Appointment.SERVICES}
    FROM appointments a
    LEFT JOIN users u ON a.user_id = u.id
    LEFT JOIN services s ON a.service_id = s.id
  `;

  /**
   * Criar novo agendamento
   * @param {Object} appointmentData - {userId, barberId, booking, date, time}, com booking de
   *   combineServices
   * @param {Object} db - Conexão da transação em andamento
   * @returns {Object} Dados do agendamento criado
   */
  static async create(appointmentData, db) {
    const { userId, barberId, booking, date, time } = appointmentData;
    const { services, price, duration } = booking;
    const serviceId = services[0].id;
    const endTime = toTime(toMinutes(time) + duration);

    const [result] = await db.query(
      "INSERT INTO appointments (user_id, barber_id, service_id, price, date, time, end_time, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'confirmed', NOW(), NOW())",
      [userId, barberId, serviceId, price, date, time, endTime]
    ).catch(rejectTakenSlot);
    await booked.saveExtras(result.insertId, services, db);

    return {
      id: result.insertId,
      userId,
      barberId,
      serviceId,
      serviceIds: services.map(({ id }) => id),
      price,
      duration,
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
              b.name as barber_name, ${Appointment.SERVICES}
      FROM appointments a
      LEFT JOIN users u ON a.user_id = u.id
      LEFT JOIN users b ON a.barber_id = b.id
      LEFT JOIN services s ON a.service_id = s.id
      ORDER BY a.date DESC, a.time DESC, a.id DESC
    `;

    return findRowsPage({ sql, count: 'SELECT COUNT(*) AS total FROM appointments' }, page);
  }

  /**
   * Buscar agendamento por ID
   * @param {Number} id - ID do agendamento
   * @param {Object} db - Conexão da transação em andamento (padrão: pool)
   * @returns {Object} Dados do agendamento ou null
   */
  static async findById(id, db = pool) {
    const [appointment] = await findRows(`
      SELECT a.*, u.name as user_name, u.email as user_email,
              b.name as barber_name, ${Appointment.SERVICES}
      FROM appointments a
      LEFT JOIN users u ON a.user_id = u.id
      LEFT JOIN users b ON a.barber_id = b.id
      LEFT JOIN services s ON a.service_id = s.id
      WHERE a.id = ?
    `, [id], db);

    return appointment || null;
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
      SELECT a.*, b.name as barber_name, ${Appointment.SERVICES}, ${Appointment.DURATION} AS duration
      FROM appointments a
      LEFT JOIN users b ON a.barber_id = b.id
      LEFT JOIN services s ON a.service_id = s.id
      ${where}
      ORDER BY a.date DESC, a.time DESC, a.id DESC
    `;

    return findRowsPage({ sql, count: `SELECT COUNT(*) AS total FROM appointments a ${where}`, params: [userId] }, page);
  }

  /**
   * Buscar agendamentos por barbeiro
   * @param {Number} barberId - ID do barbeiro
   * @returns {Array} Lista de agendamentos do barbeiro
   */
  static findByBarberId(barberId) {
    return findRows(`
      ${Appointment.SELECT_FOR_BARBER}
      WHERE a.barber_id = ?
      ORDER BY a.date DESC, a.time DESC
    `, [barberId]);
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
  static findBarberDay(barberId, date) {
    return findRows(`
      ${Appointment.SELECT_FOR_BARBER}
      WHERE a.barber_id = ? AND a.date = ? AND a.status <> 'cancelled'
      ORDER BY a.time DESC
    `, [barberId, date]);
  }

  /**
   * Buscar os próximos agendamentos não cancelados de um barbeiro
   * @param {Number} barberId - ID do barbeiro
   * @param {Object} from - { date, time } a partir de quando
   * @param {Number} limit - Quantos trazer
   * @returns {Array} Do primeiro a acontecer ao último
   */
  static findNextOfBarber(barberId, { date, time }, limit) {
    return findRows(`
      ${Appointment.SELECT_FOR_BARBER}
      WHERE a.barber_id = ? AND a.status <> 'cancelled'
        AND (a.date > ? OR (a.date = ? AND a.time >= ?))
      ORDER BY a.date ASC, a.time ASC
      LIMIT ?
    `, [barberId, date, date, time, limit]);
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
  static findBusyPeriods(barberId, date, db = pool) {
    return findBusy('barber_id', barberId, date, db);
  }

  /** O mesmo, para a agenda de um cliente, com qualquer barbeiro. */
  static findClientBusyPeriods(userId, date, db = pool) {
    return findBusy('user_id', userId, date, db);
  }

  /**
   * Buscar agendamentos por data
   * @param {String} date - Data no formato YYYY-MM-DD
   * @returns {Array} Lista de agendamentos na data
   */
  static findByDate(date) {
    return findRows(`
      SELECT a.*, u.name as user_name, u.email as user_email,
              b.name as barber_name, ${Appointment.SERVICES}
      FROM appointments a
      LEFT JOIN users u ON a.user_id = u.id
      LEFT JOIN users b ON a.barber_id = b.id
      LEFT JOIN services s ON a.service_id = s.id
      WHERE a.date = ?
      ORDER BY a.time ASC
    `, [date]);
  }

  /**
   * Buscar agendamentos passados e futuros do usuário
   * Seguindo RF23 - Visualizar Agendamentos Futuros e Passados
   * @param {Number} userId - ID do usuário
   * @returns {Object} { past: [], future: [] } agendamentos organizados por tipo
   */
  static async findPastAndFutureByUserId(userId) {
    const rows = await findRows(`
      SELECT a.*, b.name as barber_name, ${Appointment.SERVICES}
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

  /** A agenda do barbeiro num dia, com o que já foi encerrado e sem os cancelados. */
  static findByBarberAndDate(barberId, date) {
    return findRows(`
      SELECT a.*, s.price as service_price, u.name as user_name, u.phone as user_phone, u.email as user_email,
             ${Appointment.SERVICES}
      FROM appointments a
      LEFT JOIN users u ON a.user_id = u.id
      LEFT JOIN services s ON a.service_id = s.id
      WHERE a.barber_id = ? AND a.date = ? AND a.status <> 'cancelled'
      ORDER BY a.time ASC
    `, [barberId, date]);
  }

  static findByBarberDateRange(barberId, startDate, endDate) {
    return findRows(`
      SELECT a.*, s.price as service_price, u.name as user_name, u.phone as user_phone, u.email as user_email,
             ${Appointment.SERVICES}
      FROM appointments a
      LEFT JOIN users u ON a.user_id = u.id
      LEFT JOIN services s ON a.service_id = s.id
      WHERE a.barber_id = ? AND a.date BETWEEN ? AND ? AND a.status = 'confirmed'
      ORDER BY a.date ASC, a.time ASC
    `, [barberId, startDate, endDate]);
  }
}

module.exports = Appointment;
