const User = require('../models/User');
const Appointment = require('../models/Appointment');
const BarberPhoto = require('../models/BarberPhoto');
const Unavailability = require('../models/Unavailability');
const Service = require('../models/Service');
const Waitlist = require('../models/Waitlist');
const BarberService = require('../services/BarberService');
const AppError = require('../utils/AppError');
const { summarizeBilling } = require('../utils/billing');
const { handleError } = require('../utils/errorHandler');
const { shopNow } = require('../utils/shopTime');

class BarberController {
  static async dashboard(req, res) {
    try {
      const { id } = req.params;

      if (req.userRole !== 'admin' && String(req.userId) !== String(id)) {
        return res.status(403).json({ success: false, message: 'Acesso negado' });
      }

      const barber = await User.findById(id);
      if (!barber || barber.role !== 'barber') {
        return res.status(404).json({ success: false, message: 'Barbeiro não encontrado' });
      }

      const appointments = await Appointment.findByBarberId(id);

      const { date: today } = shopNow();
      const todayAppointments = appointments.filter(apt => apt.date === today && apt.status !== 'cancelled');
      const billing = summarizeBilling(todayAppointments);

      // A lista vem do mais novo para o mais antigo; aqui interessam os primeiros a acontecer
      const upcomingAppointments = appointments
        .filter(apt => apt.date > today && apt.status !== 'cancelled')
        .reverse()
        .slice(0, 10);

      const completedAppointments = appointments.filter(apt => apt.status === 'completed');
      const cancelledAppointments = appointments.filter(apt => apt.status === 'cancelled');

      const unavailabilities = await Unavailability.findByBarberId(id);
      const activeUnavailabilities = unavailabilities.filter(unav => unav.start_date <= today && unav.end_date >= today);

      const services = await Service.findAll();

      return res.json({
        success: true,
        data: {
          barber: {
            id: barber.id,
            name: barber.name,
            email: barber.email,
            phone: barber.phone,
            role: barber.role,
            photoUrl: await BarberPhoto.findUrl(id),
            createdAt: barber.created_at
          },
          appointments: {
            today: todayAppointments,
            upcoming: upcomingAppointments,
            statistics: {
              totalAppointments: appointments.length,
              completedAppointments: completedAppointments.length,
              cancelledAppointments: cancelledAppointments.length,
              pendingAppointments: appointments.filter(apt => apt.status === 'pending').length,
              confirmedAppointments: appointments.filter(apt => apt.status === 'confirmed').length,
              forecastToday: billing.forecast,
              billedToday: billing.billed,
              remainingToday: billing.remaining,
              // Nome antigo de forecastToday, até a tela trocar
              dailyProfit: billing.forecast
            }
          },
          unavailabilities: activeUnavailabilities,
          services: services.map(svc => ({
            id: svc.id,
            name: svc.name,
            description: svc.description,
            price: svc.price,
            duration: svc.duration
          }))
        }
      });
    } catch (error) {
      handleError(res, error, 'Erro ao buscar dashboard do barbeiro:', 'BarberController');
    }
  }

  static async updateAvatar(req, res) {
    try {
      const { id } = req.params;

      if (req.userRole !== 'admin' && String(req.userId) !== String(id)) {
        throw new AppError(403, 'FORBIDDEN', 'Acesso negado');
      }

      const photoUrl = await BarberService.updatePhoto(id, req.body.avatar);
      return res.json({ success: true, message: 'Foto atualizada com sucesso', data: { photoUrl } });
    } catch (error) {
      handleError(res, error, 'Erro ao atualizar a foto:', 'BarberController');
    }
  }

  // GET /api/barber/photos/:hash
  static async getPhoto(req, res) {
    try {
      const photo = await BarberPhoto.findByHash(req.params.hash);
      if (!photo) throw new AppError(404, 'NOT_FOUND', 'Foto não encontrada.');

      res.set({
        'Content-Type': photo.type,
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
        // A tela fica em outro endereço
        'Cross-Origin-Resource-Policy': 'cross-origin'
      });
      return res.send(photo.content);
    } catch (error) {
      handleError(res, error, 'Erro ao buscar a foto:', 'BarberController');
    }
  }

  // PUT /api/barber/:id/waitlist-priority
  static async setWaitlistPriority(req, res) {
    try {
      const { id } = req.params;
      const { priority } = req.body;

      const validPriorities = ['arrival_order', 'haircut_count'];
      if (!priority || !validPriorities.includes(priority)) {
        return res.status(400).json({
          success: false,
          message: 'Prioridade inválida. Use "arrival_order" ou "haircut_count".'
        });
      }

      const barber = await User.findById(id);
      if (!barber || barber.role !== 'barber') {
        return res.status(404).json({ success: false, message: 'Barbeiro não encontrado' });
      }

      if (req.userRole !== 'admin' && req.userId !== barber.id) {
        return res.status(403).json({ success: false, message: 'Acesso negado' });
      }

      await Waitlist.setBarberPriority(id, priority);

      const labels = { arrival_order: 'Ordem de chegada', haircut_count: 'Quantidade de cortes' };
      return res.json({
        success: true,
        message: `Prioridade da fila atualizada para: ${labels[priority]}`,
        data: { barberId: id, priority }
      });
    } catch (error) {
      handleError(res, error, 'Erro ao atualizar prioridade da fila:', 'BarberController');
    }
  }

  // GET /api/barber/:id/waitlist-priority
  static async getWaitlistPriority(req, res) {
    try {
      const { id } = req.params;

      if (req.userRole !== 'admin' && String(req.userId) !== String(id)) {
        return res.status(403).json({ success: false, message: 'Acesso negado' });
      }

      const barber = await User.findById(id);
      if (!barber || barber.role !== 'barber') {
        return res.status(404).json({ success: false, message: 'Barbeiro não encontrado' });
      }

      const priority = await Waitlist.getBarberPriority(id);
      return res.json({ success: true, data: { barberId: id, priority } });
    } catch (error) {
      handleError(res, error, 'Erro ao buscar prioridade da fila:', 'BarberController');
    }
  }
}

module.exports = BarberController;
