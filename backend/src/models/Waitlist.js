const pool = require('../database');
const BookedServices = require('./BookedServices');
const { withTransaction } = require('../utils/withTransaction');

const booked = new BookedServices({ table: 'waitlist_extra_services', key: 'entry_id', record: 'w' });

class Waitlist {
  // Tempo que a pessoa tem para responder a uma oferta
  static OFFER_MINUTES = parseInt(process.env.WAITLIST_TIMEOUT_MINUTES, 10) || 15;

  // Fim do prazo de uma oferta aberta ou já respondida
  static EXPIRES_AT = `DATE_ADD(w.notified_at, INTERVAL ${Waitlist.OFFER_MINUTES} MINUTE)`;

  // Os serviços da entrada "w", que precisa vir junto do primeiro deles, em "s"
  static SERVICE_NAMES = booked.NAMES;
  static SERVICES = `
    ${booked.NAMES} AS service_name, ${booked.IDS} AS service_ids, ${booked.MINUTES} AS service_duration
  `;

  /** Colocar alguém na fila. `booking` vem de combineServices. */
  static async create({ userId, barberId, booking, date, time }, db) {
    const serviceIds = booking.services.map(({ id }) => id);
    const [serviceId] = serviceIds;
    const [result] = await db.query(
      `INSERT INTO waitlist_entries (user_id, barber_id, service_id, date, time, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'waiting', NOW(), NOW())`,
      [userId, barberId, serviceId, date, time]
    );
    await booked.saveExtras(result.insertId, booking.services, db);

    return { id: result.insertId, userId, barberId, serviceId, serviceIds, date, time, status: 'waiting' };
  }

  static async findById(id, db = pool) {
    const [rows] = await db.query(`
      SELECT w.*, u.name as user_name, u.email as user_email, u.phone as user_phone,
             b.name as barber_name, ${Waitlist.SERVICES},
             IF(w.status = 'notified', ${Waitlist.EXPIRES_AT}, NULL) AS expires_at
      FROM waitlist_entries w
      LEFT JOIN users u ON w.user_id = u.id
      LEFT JOIN users b ON w.barber_id = b.id
      LEFT JOIN services s ON w.service_id = s.id
      WHERE w.id = ?
    `, [id]);
    return BookedServices.read(rows)[0] || null;
  }

  /** Períodos reservados por ofertas da fila que ainda esperam resposta. */
  static async findOfferedPeriods(barberId, date, db = pool) {
    const [rows] = await db.query(`
      SELECT w.id, w.time AS start_time, ADDTIME(w.time, SEC_TO_TIME(${booked.MINUTES} * 60)) AS end_time
      FROM waitlist_entries w
      JOIN services s ON w.service_id = s.id
      WHERE w.barber_id = ? AND w.date = ? AND w.status = 'notified'
    `, [barberId, date]);
    return rows;
  }

  static async findByUserBarberDateTime(userId, barberId, date, time, db = pool) {
    const [rows] = await db.query(
      `SELECT * FROM waitlist_entries
       WHERE user_id = ? AND barber_id = ? AND date = ? AND time = ?
         AND status IN ('waiting', 'notified')`,
      [userId, barberId, date, time]
    );
    return rows.length > 0 ? rows[0] : null;
  }

  /** Critério da fila do barbeiro: arrival_order ou haircut_count. */
  static async getBarberPriority(barberId, db = pool) {
    const [rows] = await db.query(
      'SELECT waitlist_priority FROM barbers WHERE user_id = ?',
      [barberId]
    );
    return rows[0]?.waitlist_priority || 'arrival_order';
  }

  static async setBarberPriority(barberId, priority) {
    await pool.query(
      `INSERT INTO barbers (user_id, waitlist_priority) VALUES (?, ?)
       ON DUPLICATE KEY UPDATE waitlist_priority = VALUES(waitlist_priority)`,
      [barberId, priority]
    );
  }

  // Checks whether any entry in this slot has manual_position set (means barber has manually ordered the queue)
  static async _hasManualOrder(db, barberId, date, time) {
    const [rows] = await db.query(
      `SELECT COUNT(*) as c FROM waitlist_entries
       WHERE barber_id = ? AND date = ? AND time = ? AND status = 'waiting' AND manual_position IS NOT NULL`,
      [barberId, date, time]
    );
    return rows[0].c > 0;
  }

  // Rule 8: list is locked once any entry has been notified/expired/converted
  static async isSlotLocked(barberId, date, time) {
    const [rows] = await pool.query(
      `SELECT COUNT(*) as c FROM waitlist_entries
       WHERE barber_id = ? AND date = ? AND time = ?
         AND status IN ('notified', 'expired', 'converted')`,
      [barberId, date, time]
    );
    return rows[0].c > 0;
  }

  static async getPositionInQueue(id) {
    const [entryRows] = await pool.query(
      'SELECT * FROM waitlist_entries WHERE id = ?',
      [id]
    );
    if (!entryRows.length) return null;

    const { barber_id, date, time, id: entryId, user_id, manual_position } = entryRows[0];

    // If this entry has a manual_position, count entries with lower manual_position
    if (manual_position !== null && manual_position !== undefined) {
      const [countRows] = await pool.query(
        `SELECT COUNT(*) as ahead FROM waitlist_entries
         WHERE barber_id = ? AND date = ? AND time = ? AND status = 'waiting'
           AND manual_position IS NOT NULL AND manual_position < ?`,
        [barber_id, date, time, manual_position]
      );
      return countRows[0].ahead + 1;
    }

    // No manual position — use natural priority
    const priority = await Waitlist.getBarberPriority(barber_id);

    if (priority === 'haircut_count') {
      const [myCutsRows] = await pool.query(
        `SELECT COUNT(*) as cuts FROM appointments
         WHERE user_id = ? AND barber_id = ? AND status = 'completed'`,
        [user_id, barber_id]
      );
      const myCuts = myCutsRows[0].cuts;

      // Ahead: more completed cuts, or same cuts but lower id (arrived earlier)
      const [countRows] = await pool.query(
        `SELECT COUNT(*) as ahead
         FROM (
           SELECT w2.id,
             (SELECT COUNT(*) FROM appointments
              WHERE user_id = w2.user_id AND barber_id = w2.barber_id
                AND status = 'completed') as cuts
           FROM waitlist_entries w2
           WHERE w2.barber_id = ? AND w2.date = ? AND w2.time = ?
             AND w2.status = 'waiting' AND w2.id != ?
             AND w2.manual_position IS NULL
         ) ranked
         WHERE ranked.cuts > ? OR (ranked.cuts = ? AND ranked.id < ?)`,
        [barber_id, date, time, entryId, myCuts, myCuts, entryId]
      );
      // Also count all entries that have manual_position (they take priority slots)
      const [manualCount] = await pool.query(
        `SELECT COUNT(*) as c FROM waitlist_entries
         WHERE barber_id = ? AND date = ? AND time = ? AND status = 'waiting' AND manual_position IS NOT NULL`,
        [barber_id, date, time]
      );
      return manualCount[0].c + countRows[0].ahead + 1;
    }

    // Arrival order: count waiting entries with lower id
    const [countRows] = await pool.query(
      `SELECT COUNT(*) as ahead FROM waitlist_entries
       WHERE barber_id = ? AND date = ? AND time = ? AND status = 'waiting' AND id < ?
         AND manual_position IS NULL`,
      [barber_id, date, time, entryId]
    );
    const [manualCount] = await pool.query(
      `SELECT COUNT(*) as c FROM waitlist_entries
       WHERE barber_id = ? AND date = ? AND time = ? AND status = 'waiting' AND manual_position IS NOT NULL`,
      [barber_id, date, time]
    );
    return manualCount[0].c + countRows[0].ahead + 1;
  }

  // Rule 4: Full waitlist for barber view — returns ordered list with position, name, time in queue
  static async getFullWaitlist(barberId, date, time, db = pool) {
    const hasManual = await Waitlist._hasManualOrder(db, barberId, date, time);
    const priority = await Waitlist.getBarberPriority(barberId, db);

    let orderClause;
    if (hasManual) {
      orderClause = 'COALESCE(w.manual_position, 999999) ASC, w.id ASC';
    } else if (priority === 'haircut_count') {
      orderClause = 'haircut_count DESC, w.id ASC';
    } else {
      orderClause = 'w.id ASC';
    }

    const [rows] = await db.query(`
      SELECT
        w.id,
        w.user_id,
        w.service_id,
        w.date,
        w.time,
        w.status,
        w.created_at,
        w.manual_position,
        w.pending_position,
        u.name as user_name,
        u.phone as user_phone,
        ${Waitlist.SERVICES},
        TIMESTAMPDIFF(MINUTE, w.created_at, NOW()) as minutes_waiting,
        (SELECT COUNT(*) FROM appointments a
         WHERE a.user_id = w.user_id AND a.barber_id = w.barber_id
           AND a.status = 'completed') as haircut_count
      FROM waitlist_entries w
      LEFT JOIN users u ON w.user_id = u.id
      LEFT JOIN services s ON w.service_id = s.id
      WHERE w.barber_id = ? AND w.date = ? AND w.time = ? AND w.status = 'waiting'
      ORDER BY ${orderClause}
    `, [barberId, date, time]);

    return BookedServices.read(rows).map((row, index) => ({ ...row, position: index + 1 }));
  }

  // Rule 5: Get all time slots that have waiting clients for a barber on a given date
  static async getWaitlistSlots(barberId, date, db = pool) {
    const [rows] = await db.query(
      `SELECT time, COUNT(*) as waiting_count
       FROM waitlist_entries
       WHERE barber_id = ? AND date = ? AND status = 'waiting'
       GROUP BY time
       ORDER BY time ASC`,
      [barberId, date]
    );
    return rows;
  }

  // Rules 6 & 7: Store pending position changes (not applied until confirmed)
  static async setPendingPositions(barberId, date, time, positions) {
    await withTransaction(async (connection) => {
      // Clear existing pending positions for this slot
      await connection.query(
        `UPDATE waitlist_entries SET pending_position = NULL
         WHERE barber_id = ? AND date = ? AND time = ? AND status = 'waiting'`,
        [barberId, date, time]
      );

      // Set new pending positions
      for (const { id, position } of positions) {
        await connection.query(
          `UPDATE waitlist_entries SET pending_position = ?
           WHERE id = ? AND barber_id = ? AND date = ? AND time = ? AND status = 'waiting'`,
          [position, id, barberId, date, time]
        );
      }
    });
  }

  // Rule 7: Apply pending positions to manual_position
  static async confirmPositionChanges(barberId, date, time) {
    const [result] = await pool.query(
      `UPDATE waitlist_entries
       SET manual_position = pending_position, pending_position = NULL, updated_at = NOW()
       WHERE barber_id = ? AND date = ? AND time = ? AND status = 'waiting'
         AND pending_position IS NOT NULL`,
      [barberId, date, time]
    );
    return result.affectedRows;
  }

  // Rule 7: Cancel pending changes without applying
  static async cancelPendingReorder(barberId, date, time) {
    await pool.query(
      `UPDATE waitlist_entries SET pending_position = NULL
       WHERE barber_id = ? AND date = ? AND time = ? AND status = 'waiting'`,
      [barberId, date, time]
    );
  }

  static async findByUserId(userId) {
    const [rows] = await pool.query(`
      SELECT w.*, b.name as barber_name, ${Waitlist.SERVICES},
             IF(w.status = 'notified', ${Waitlist.EXPIRES_AT}, NULL) AS expires_at
      FROM waitlist_entries w
      LEFT JOIN users b ON w.barber_id = b.id
      LEFT JOIN services s ON w.service_id = s.id
      WHERE w.user_id = ?
      ORDER BY w.created_at DESC
    `, [userId]);
    return BookedServices.read(rows);
  }

  /** Filas em que a pessoa espera ou tem uma vaga oferecida. */
  static async findOpenByUserId(userId, db = pool) {
    const [rows] = await db.query(
      "SELECT id, barber_id, date, time, status FROM waitlist_entries WHERE user_id = ? AND status IN ('waiting', 'notified')",
      [userId]
    );
    return rows;
  }

  /** Apagar as filas de dias que passaram há mais de `days` dias. */
  static async deleteOlderThan(days) {
    await pool.query('DELETE FROM waitlist_entries WHERE date < DATE_SUB(CURDATE(), INTERVAL ? DAY)', [days]);
  }

  static async notifyEntry(id, db = pool) {
    await db.query(
      `UPDATE waitlist_entries SET status = 'notified', notified_at = NOW(), updated_at = NOW() WHERE id = ?`,
      [id]
    );
    return await this.findById(id, db);
  }

  static async findExpiredNotified() {
    const [rows] = await pool.query(`
      SELECT w.* FROM waitlist_entries w
      WHERE w.status = 'notified' AND ${Waitlist.EXPIRES_AT} < NOW()
    `);
    return rows;
  }

  static async updateStatus(id, status, db = pool) {
    const [result] = await db.query(
      'UPDATE waitlist_entries SET status = ?, updated_at = NOW() WHERE id = ?',
      [status, id]
    );
    if (result.affectedRows === 0) return null;
    return await this.findById(id, db);
  }
}

module.exports = Waitlist;
