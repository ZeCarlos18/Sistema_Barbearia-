const pool = require('../database');
const User = require('../models/User');
const Appointment = require('../models/Appointment');
const BarberAvailability = require('../models/BarberAvailability');
const BarberPhoto = require('../models/BarberPhoto');
const AppError = require('../utils/AppError');
const { summarizeBilling } = require('../utils/billing');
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
               COUNT(a.id) AS total_appointments,
               SUM(a.status = 'completed') AS completed_appointments,
               SUM(a.status = 'confirmed') AS confirmed_appointments,
               SUM(a.status = 'pending') AS pending_appointments,
               SUM(a.status = 'cancelled') AS cancelled_appointments,
               SUM(IF(a.status = 'completed', a.price, 0)) AS total_revenue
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
        totalAppointments: Number(barber.total_appointments || 0),
        completedAppointments: Number(barber.completed_appointments || 0),
        confirmedAppointments: Number(barber.confirmed_appointments || 0),
        pendingAppointments: Number(barber.pending_appointments || 0),
        cancelledAppointments: Number(barber.cancelled_appointments || 0),
        totalRevenue: Number(barber.total_revenue || 0)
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

    const appointments = await Appointment.findByBarberId(id);

    const totalAppointments = appointments.length;
    const completedAppointments = appointments.filter(apt => apt.status === 'completed');
    const confirmedAppointments = appointments.filter(apt => apt.status === 'confirmed');
    const pendingAppointments = appointments.filter(apt => apt.status === 'pending');
    const cancelledAppointments = appointments.filter(apt => apt.status === 'cancelled');

    const now = shopNow();
    const startsAt = ({ date, time }) => `${date} ${time.slice(0, 5)}`;
    const schedule = appointments
      .filter(apt => apt.status !== 'cancelled' && startsAt(apt) >= startsAt(now))
      .sort((a, b) => startsAt(a).localeCompare(startsAt(b)))
      .slice(0, 20);

    const chartData = {
      appointmentsByStatus: {
        completed: completedAppointments.length,
        confirmed: confirmedAppointments.length,
        pending: pendingAppointments.length,
        cancelled: cancelledAppointments.length
      },
      revenueByDate: {},
      cutsByDate: {}
    };

    const revenueMap = new Map();
    const cutsMap = new Map();

    completedAppointments.forEach(apt => {
      revenueMap.set(apt.date, (revenueMap.get(apt.date) || 0) + Number(apt.price));
      cutsMap.set(apt.date, (cutsMap.get(apt.date) || 0) + 1);
    });

    Array.from(revenueMap.entries()).sort((a, b) => a[0].localeCompare(b[0])).forEach(([date, value]) => {
      chartData.revenueByDate[date] = Number(value.toFixed(2));
    });

    Array.from(cutsMap.entries()).sort((a, b) => a[0].localeCompare(b[0])).forEach(([date, value]) => {
      chartData.cutsByDate[date] = value;
    });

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
        totalAppointments,
        completedAppointments: completedAppointments.length,
        confirmedAppointments: confirmedAppointments.length,
        pendingAppointments: pendingAppointments.length,
        cancelledAppointments: cancelledAppointments.length,
        totalRevenue: summarizeBilling(appointments).billed,
        cutsPerformed: completedAppointments.length
      },
      schedule: schedule.map(apt => ({
        id: apt.id,
        userId: apt.user_id,
        userName: apt.user_name,
        serviceName: apt.service_name,
        date: apt.date,
        time: apt.time.slice(0, 5),
        status: apt.status,
        price: Number(apt.price)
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
