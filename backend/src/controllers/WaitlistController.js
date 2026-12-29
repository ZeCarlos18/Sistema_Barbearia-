const Waitlist = require('../models/Waitlist');
const User = require('../models/User');
const AppointmentService = require('../services/AppointmentService');
const WaitlistService = require('../services/WaitlistService');
const { handleError } = require('../utils/errorHandler');

class WaitlistController {
  // ─── CLIENT ENDPOINTS ────────────────────────────────────────────────────────

  static async join(req, res) {
    try {
      const { barberId, serviceIds, serviceId, date, time } = req.body;

      const entry = await WaitlistService.join({ userId: req.userId, barberId, serviceIds, serviceId, date, time });
      const position = await Waitlist.getPositionInQueue(entry.id);

      res.status(201).json({
        success: true,
        message: `Você entrou na fila de espera na posição ${position}.`,
        data: { ...entry, position }
      });
    } catch (error) {
      handleError(res, error, 'Erro ao entrar na fila de espera', 'WaitlistController');
    }
  }

  static async getPosition(req, res) {
    try {
      const { id } = req.params;
      const entry = await Waitlist.findById(id);

      if (!entry) {
        return res.status(404).json({ success: false, message: 'Entrada na fila não encontrada' });
      }

      if (entry.user_id !== req.userId) {
        return res.status(403).json({ success: false, message: 'Acesso negado' });
      }

      const position = await Waitlist.getPositionInQueue(id);
      res.json({ success: true, data: { ...entry, position } });
    } catch (error) {
      handleError(res, error, 'Erro ao buscar posição na fila', 'WaitlistController');
    }
  }

  static async getMyWaitlist(req, res) {
    try {
      const entries = await Waitlist.findByUserId(req.userId);
      res.json({ success: true, data: entries });
    } catch (error) {
      handleError(res, error, 'Erro ao listar fila de espera', 'WaitlistController');
    }
  }

  static async accept(req, res) {
    try {
      const appointment = await AppointmentService.createFromOffer(req.params.id, req.userId);

      res.status(201).json({
        success: true,
        message: 'Agendamento confirmado com sucesso!',
        data: appointment
      });
    } catch (error) {
      handleError(res, error, 'Erro ao aceitar vaga', 'WaitlistController');
    }
  }

  static async refuse(req, res) {
    try {
      await WaitlistService.refuse(req.params.id, req.userId);
      res.json({ success: true, message: 'Vaga recusada.' });
    } catch (error) {
      handleError(res, error, 'Erro ao recusar vaga', 'WaitlistController');
    }
  }

  static async cancel(req, res) {
    try {
      await WaitlistService.leave(req.params.id, req.userId);
      res.json({ success: true, message: 'Você saiu da fila de espera com sucesso.' });
    } catch (error) {
      handleError(res, error, 'Erro ao cancelar entrada na fila', 'WaitlistController');
    }
  }

  // ─── BARBER MANAGEMENT ENDPOINTS ─────────────────────────────────────────────

  // Validates that the authenticated user is the barber or an admin
  static _assertBarberOrAdmin(req, barberId) {
    if (req.userRole !== 'admin' && req.userId !== parseInt(barberId)) {
      return false;
    }
    return true;
  }

  // Rule 4 & 5: GET /api/waitlist/barber/:barberId/date/:date/slots
  // Returns all time slots with waiting clients for a date
  static async getWaitlistSlots(req, res) {
    try {
      const { barberId, date } = req.params;

      if (!WaitlistController._assertBarberOrAdmin(req, barberId)) {
        return res.status(403).json({ success: false, message: 'Acesso negado' });
      }

      const barber = await User.findById(barberId);
      if (!barber || barber.role !== 'barber') {
        return res.status(404).json({ success: false, message: 'Barbeiro não encontrado' });
      }

      const slots = await Waitlist.getWaitlistSlots(barberId, date);
      res.json({ success: true, data: slots });
    } catch (error) {
      handleError(res, error, 'Erro ao buscar horários da fila', 'WaitlistController');
    }
  }

  // Rule 4: GET /api/waitlist/barber/:barberId/date/:date/time/:time
  // Returns full ordered waitlist for a specific slot (barber view)
  static async getSlotWaitlist(req, res) {
    try {
      const { barberId, date, time } = req.params;

      if (!WaitlistController._assertBarberOrAdmin(req, barberId)) {
        return res.status(403).json({ success: false, message: 'Acesso negado' });
      }

      const normalizedTime = time.substring(0, 5);
      const [entries, locked] = await Promise.all([
        Waitlist.getFullWaitlist(barberId, date, normalizedTime),
        Waitlist.isSlotLocked(barberId, date, normalizedTime)
      ]);

      res.json({ success: true, data: { entries, locked } });
    } catch (error) {
      handleError(res, error, 'Erro ao buscar fila do horário', 'WaitlistController');
    }
  }

  // Rules 3, 6 & 7: POST /api/waitlist/barber/:barberId/date/:date/time/:time/reorder
  // Sets pending positions (draft). Body: { positions: [{id, position}] }
  static async setPendingPositions(req, res) {
    try {
      const { barberId, date, time } = req.params;
      const { positions } = req.body;

      if (!WaitlistController._assertBarberOrAdmin(req, barberId)) {
        return res.status(403).json({ success: false, message: 'Acesso negado' });
      }

      if (!Array.isArray(positions) || positions.length === 0) {
        return res.status(400).json({ success: false, message: 'Lista de posições é obrigatória' });
      }

      for (const p of positions) {
        if (!p.id || typeof p.position !== 'number' || p.position < 1) {
          return res.status(400).json({ success: false, message: 'Cada item deve ter id e position válidos' });
        }
      }

      const normalizedTime = time.substring(0, 5);

      // Rule 8: block changes if notification process has started
      const locked = await Waitlist.isSlotLocked(barberId, date, normalizedTime);
      if (locked) {
        return res.status(409).json({
          success: false,
          message: 'A ordem da fila está bloqueada pois o processo de notificação já foi iniciado.'
        });
      }

      await Waitlist.setPendingPositions(barberId, date, normalizedTime, positions);

      const entries = await Waitlist.getFullWaitlist(barberId, date, normalizedTime);
      res.json({
        success: true,
        message: 'Alterações salvas como rascunho. Confirme para aplicar.',
        data: { entries }
      });
    } catch (error) {
      handleError(res, error, 'Erro ao salvar posições pendentes', 'WaitlistController');
    }
  }

  // Rule 7: POST /api/waitlist/barber/:barberId/date/:date/time/:time/confirm-reorder
  // Applies pending positions to the official queue order
  static async confirmReorder(req, res) {
    try {
      const { barberId, date, time } = req.params;

      if (!WaitlistController._assertBarberOrAdmin(req, barberId)) {
        return res.status(403).json({ success: false, message: 'Acesso negado' });
      }

      const normalizedTime = time.substring(0, 5);

      // Rule 8: block if notification process has started
      const locked = await Waitlist.isSlotLocked(barberId, date, normalizedTime);
      if (locked) {
        return res.status(409).json({
          success: false,
          message: 'A ordem da fila está bloqueada pois o processo de notificação já foi iniciado.'
        });
      }

      const affected = await Waitlist.confirmPositionChanges(barberId, date, normalizedTime);
      if (affected === 0) {
        return res.status(400).json({ success: false, message: 'Nenhuma alteração pendente encontrada.' });
      }

      const entries = await Waitlist.getFullWaitlist(barberId, date, normalizedTime);
      res.json({
        success: true,
        message: 'Ordem da fila atualizada com sucesso.',
        data: { entries }
      });
    } catch (error) {
      handleError(res, error, 'Erro ao confirmar reordenação', 'WaitlistController');
    }
  }

  // Rule 7: DELETE /api/waitlist/barber/:barberId/date/:date/time/:time/pending
  // Cancels pending changes without applying them
  static async cancelPendingReorder(req, res) {
    try {
      const { barberId, date, time } = req.params;

      if (!WaitlistController._assertBarberOrAdmin(req, barberId)) {
        return res.status(403).json({ success: false, message: 'Acesso negado' });
      }

      const normalizedTime = time.substring(0, 5);
      await Waitlist.cancelPendingReorder(barberId, date, normalizedTime);

      const entries = await Waitlist.getFullWaitlist(barberId, date, normalizedTime);
      res.json({
        success: true,
        message: 'Alterações pendentes descartadas.',
        data: { entries }
      });
    } catch (error) {
      handleError(res, error, 'Erro ao cancelar alterações pendentes', 'WaitlistController');
    }
  }
}

module.exports = WaitlistController;
