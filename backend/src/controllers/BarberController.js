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

      const { date: today } = shopNow();
      const todayAppointments = await Appointment.findBarberDay(id, today);
      const billing = summarizeBilling(todayAppointments);

      // A partir do fim do dia de hoje
      const upcomingAppointments = await Appointment.findNextOfBarber(id, { date: today, time: '24:00' }, 10);

      const totals = await Appointment.countOfBarber(id);
      const activeUnavailabilities = await Unavailability.findActiveUnavailabilities(id, today);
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
              totalAppointments: totals.total,
              completedAppointments: totals.completed,
              cancelledAppointments: totals.cancelled,
              pendingAppointments: totals.pending,
              confirmedAppointments: totals.confirmed,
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
