const pool = require('../database');
const User = require('../models/User');
const Appointment = require('../models/Appointment');
const BarberAvailability = require('../models/BarberAvailability');
const BarberPhoto = require('../models/BarberPhoto');
const AppError = require('../utils/AppError');
const { parsePhoto, photoUrl } = require('../utils/photo');
const { shopNow } = require('../utils/shopTime');
const { withTransaction } = require('../utils/withTransaction');

class BarberService {
  /**
   * Cadastrar um barbeiro com a foto e os horários de atendimento dele
   * @param {Object} data - {name, email, password, phone, photo} e os horários, como em
   *   BarberAvailability.setSchedule. photo é uma data URL, ou vazia
   * @returns {Object} Dados do barbeiro criado
   */
  static async createBarber({ name, email, password, phone, photo, ...schedule }) {
    const picture = photo ? parsePhoto(photo) : null;

    try {
      return await withTransaction(async (connection) => {
        const barber = await User.create({ name, email, password, phone, role: 'barber' }, connection);
        await BarberAvailability.setSchedule(barber.id, schedule, connection);
        const url = picture && (await BarberPhoto.save(barber.id, picture, connection));
        return { ...barber, photoUrl: url };
      });
    } catch (error) {
      if (!['EMAIL_ALREADY_EXISTS', 'PHONE_ALREADY_EXISTS'].includes(error.message)) throw error;
      throw new AppError(409, 'ALREADY_EXISTS', 'Este e-mail ou telefone já está em uso.');
    }
  }

  /**
   * Trocar a foto de um barbeiro
   * @param {Number} id - ID do barbeiro
   * @param {String} photo - Data URL da imagem
   * @returns {String} Endereço da foto
   */
  static async updatePhoto(id, photo) {
    const picture = parsePhoto(photo);
    const barber = await User.findById(id);
    if (barber?.role !== 'barber') throw new AppError(404, 'NOT_FOUND', 'Barbeiro não encontrado.');

    return withTransaction((connection) => BarberPhoto.save(barber.id, picture, connection));
  }

  static async getAdminBarberList() {
    const connection = await pool.getConnection();
    try {
      const [rows] = await connection.query(`
        SELECT u.id,
               u.name,
               u.email,
               u.phone,
               u.role,
               u.active,
               u.created_at,
               MAX(p.hash) AS photo_hash,
               ${Appointment.TOTALS}
        FROM users u
        LEFT JOIN barber_photos p ON p.barber_id = u.id
        LEFT JOIN appointments a ON a.barber_id = u.id
        WHERE u.role = 'barber'
        GROUP BY u.id
        ORDER BY u.name ASC
      `);

      return rows.map(barber => ({
        id: barber.id,
        name: barber.name,
        email: barber.email,
        phone: barber.phone,
        photoUrl: photoUrl(barber.photo_hash),
        active: Boolean(barber.active),
        createdAt: barber.created_at,
        totalAppointments: barber.total,
        completedAppointments: barber.completed,
        confirmedAppointments: barber.confirmed,
        pendingAppointments: barber.pending,
        cancelledAppointments: barber.cancelled,
        totalRevenue: barber.billed
      }));
    } finally {
      connection.release();
    }
  }

  static async getBarberDetails(id) {
    const barber = await User.findById(id);
    if (!barber || barber.role !== 'barber') {
      return null;
    }

    const { total, completed, confirmed, pending, cancelled, billed } = await Appointment.countOfBarber(id);
    const schedule = await Appointment.findNextOfBarber(id, shopNow(), 20);
    const days = await Appointment.findCompletedByDay(id);

    const chartData = {
      appointmentsByStatus: { completed, confirmed, pending, cancelled },
      revenueByDate: Object.fromEntries(days.map((day) => [day.date, day.billed])),
      cutsByDate: Object.fromEntries(days.map((day) => [day.date, day.cuts]))
    };

    return {
      barber: {
        id: barber.id,
        name: barber.name,
        email: barber.email,
        phone: barber.phone,
        photoUrl: await BarberPhoto.findUrl(id),
        role: barber.role,
        active: Boolean(barber.active),
        createdAt: barber.created_at
      },
      statistics: {
        totalAppointments: total,
        completedAppointments: completed,
        confirmedAppointments: confirmed,
        pendingAppointments: pending,
        cancelledAppointments: cancelled,
        totalRevenue: billed,
        cutsPerformed: completed
      },
      schedule: schedule.map(apt => ({
        id: apt.id,
        userId: apt.user_id,
        userName: apt.user_name,
        serviceName: apt.service_name,
        date: apt.date,
        time: apt.time.slice(0, 5),
        status: apt.status,
        price: apt.price
      })),
      chartData
    };
  }

  static async deactivateBarber(id) {
    const barber = await User.findById(id);
    if (!barber || barber.role !== 'barber') {
      return null;
    }

    const updated = await User.updateActive(id, false);
    if (!updated) {
      return null;
    }

    return { id, active: false };
  }
}

module.exports = BarberService;
