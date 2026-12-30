const Appointment = require('../models/Appointment');
const AppointmentService = require('../services/AppointmentService');
const AvailabilityService = require('../services/AvailabilityService');
const AppError = require('../utils/AppError');
const { parsePage } = require('../utils/pagination');
const { isDate, isId } = require('../utils/validation');
const { handleError } = require('../utils/errorHandler');

/** Horários livres de um barbeiro numa data, depois de conferir os dois. */
const findDay = (barberId, date) => {
  if (!isId(barberId) || !isDate(date)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Barbeiro ou data inválidos.');
  }
  return AvailabilityService.getDay(barberId, date);
};

/** Quem está fazendo o pedido, para as regras de permissão do serviço. */
const actorOf = (req) => ({ id: req.userId, role: req.userRole });

class AppointmentController {
/**
   * Criar novo agendamento
   */
  static async create(req, res) {
    try {
      if (!req.userId) return res.status(401).json({ success: false, message: 'Usuário não autenticado' });

      // O userId sempre vem do token autenticado, nunca do corpo da requisição:
      // isso impede que alguém crie agendamentos em nome de outro usuário.
      const { barberId, serviceIds, serviceId, date, time } = req.body;
      const appointment = await AppointmentService.createForClient({
        userId: req.userId,
        barberId,
        serviceIds,
        serviceId,
        date,
        time
      });

      res.status(201).json({ success: true, data: appointment });
    } catch (error) {
      handleError(res, error, 'Erro ao criar agendamento', 'AppointmentController');
    }
  }

  static async findAll(req, res) {
    try {
      const appointments = await Appointment.findAll(parsePage(req.query));
      res.json({ success: true, ...appointments });
    } catch (error) {
      handleError(res, error, 'Erro ao listar agendamentos');
    }
  }

  static async findById(req, res) {
    try {
      if (!req.userId) return res.status(401).json({ success: false, message: 'Usuário não autenticado' });

      const appointment = await Appointment.findById(req.params.id);
      if (!appointment) return res.status(404).json({ success: false, message: 'Agendamento não encontrado' });

      const isOwner = String(appointment.user_id) === String(req.userId);
      const isAssignedBarber = req.userRole === 'barber' && String(appointment.barber_id) === String(req.userId);
      const isAdmin = req.userRole === 'admin';
      if (!isOwner && !isAssignedBarber && !isAdmin) {
        return res.status(403).json({ success: false, message: 'Acesso negado' });
      }

      res.json({ success: true, data: appointment });
    } catch (error) {
      handleError(res, error, 'Erro ao buscar agendamento');
    }
  }

  static async findMyAppointments(req, res) {
    try {
      if (!req.userId) return res.status(401).json({ success: false, message: 'Usuário não autenticado' });
      const appointments = await Appointment.findByUserId(req.userId, parsePage(req.query));
      res.json({ success: true, ...appointments });
    } catch (error) {
      handleError(res, error, 'Erro ao listar agendamentos do usuário');
    }
  }

  static async findMyPastAndFutureAppointments(req, res) {
    try {
      if (!req.userId) return res.status(401).json({ success: false, message: 'Usuário não autenticado' });
      const appointments = await Appointment.findPastAndFutureByUserId(req.userId);
      res.json({ success: true, data: appointments });
    } catch (error) {
      handleError(res, error, 'Erro ao listar agendamentos (passados e futuros)');
    }
  }

  static async findByBarber(req, res) {
    try {
      if (!req.userId || !req.userRole) return res.status(401).json({ success: false, message: 'Usuário não autenticado' });
      if (req.userRole !== 'admin' && req.userRole !== 'barber') {
        return res.status(403).json({ success: false, message: 'Acesso negado' });
      }
      if (req.userRole === 'barber' && String(req.userId) !== String(req.params.barberId)) {
        return res.status(403).json({ success: false, message: 'Barbeiro só pode visualizar sua própria agenda' });
      }

      const appointments = await Appointment.findByBarberId(req.params.barberId);
      res.json({ success: true, data: appointments });
    } catch (error) {
      handleError(res, error, 'Erro ao listar agendamentos do barbeiro');
    }
  }

  static async getAvailableTimes(req, res) {
    try {
      const { barberId } = req.params;
      const { date } = req.query;

      const { slots, availableTimes } = await findDay(barberId, date);
      const occupiedTimes = slots.filter(({ status }) => status === 'occupied').map(({ time }) => time);

      res.json({ success: true, data: { barberId, date, availableTimes, occupiedTimes } });
    } catch (error) {
      handleError(res, error, 'Erro ao buscar horários disponíveis');
    }
  }

  static async findByDate(req, res) {
    try {
      if (!req.userId || !req.userRole) return res.status(401).json({ success: false, message: 'Usuário não autenticado' });
      if (!['admin', 'barber'].includes(req.userRole)) {
        return res.status(403).json({ success: false, message: 'Acesso negado' });
      }

      const appointments = await Appointment.findByDate(req.params.date);

      // O admin vê a agenda da barbearia; o barbeiro, só a própria
      const data = req.userRole === 'admin'
        ? appointments
        : appointments.filter((appointment) => String(appointment.barber_id) === String(req.userId));

      res.json({ success: true, data });
    } catch (error) {
      handleError(res, error, 'Erro ao listar agendamentos por data');
    }
  }

  static async updateStatus(req, res) {
    try {
      const { status } = req.body;
      const appointment = await AppointmentService.changeStatus(req.params.id, status, actorOf(req));
      res.json({ success: true, data: appointment });
    } catch (error) {
      handleError(res, error, 'Erro ao atualizar status');
    }
  }

  static async confirm(req, res) {
    try {
      const appointment = await AppointmentService.changeStatus(req.params.id, 'confirmed', actorOf(req));
      res.json({ success: true, data: appointment });
    } catch (error) {
      handleError(res, error, 'Erro ao confirmar agendamento');
    }
  }

  static async cancel(req, res) {
    try {
      const appointment = await AppointmentService.cancel(req.params.id, actorOf(req));
      res.json({ success: true, message: 'Agendamento cancelado com sucesso.', data: appointment });
    } catch (error) {
      handleError(res, error, 'Erro ao cancelar agendamento');
    }
  }

  static async reschedule(req, res) {
    try {
      const { date, time } = req.body;
      const appointment = await AppointmentService.reschedule(req.params.id, { date, time }, actorOf(req));
      res.json({ success: true, data: appointment });
    } catch (error) {
      handleError(res, error, 'Erro ao remarcar agendamento');
    }
  }

  static async delete(req, res) {
    try {
      const deleted = await Appointment.delete(req.params.id);
      if (!deleted) return res.status(404).json({ success: false, message: 'Agendamento não encontrado' });
      res.json({ success: true, message: 'Agendamento deletado' });
    } catch (error) {
      handleError(res, error, 'Erro ao deletar agendamento');
    }
  }

  /**
   * RF28 - Apagar Cortes do Histórico
   * Remove o agendamento apenas da visão de histórico do próprio usuário (soft-hide).
   * Não altera os registros administrativos: o agendamento continua existindo e visível
   * para o barbeiro/admin nas telas de agenda.
   * Só é permitido para agendamentos do próprio usuário com status "completed" (Realizado)
   * ou "cancelled" (Cancelado); agendamentos "confirmed" (Confirmado) não podem ser removidos.
   */
  static async deleteFromHistory(req, res) {
    try {
      if (!req.userId) return res.status(401).json({ success: false, message: 'Usuário não autenticado' });

      const { id } = req.params;
      const appointment = await Appointment.findById(id);

      if (!appointment) {
        return res.status(404).json({ success: false, message: 'Agendamento não encontrado' });
      }

      if (String(appointment.user_id) !== String(req.userId)) {
        return res.status(403).json({ success: false, message: 'Você só pode remover agendamentos do seu próprio histórico' });
      }

      if (!['completed', 'cancelled'].includes(appointment.status)) {
        return res.status(409).json({
          success: false,
          message: 'Apenas agendamentos com status Realizado ou Cancelado podem ser removidos do histórico.'
        });
      }

      const hidden = await Appointment.hideFromHistory(id, req.userId);
      if (!hidden) {
        return res.status(409).json({ success: false, message: 'Não foi possível remover o agendamento do histórico.' });
      }

      res.json({ success: true, message: 'Agendamento removido do histórico com sucesso.' });
    } catch (error) {
      handleError(res, error, 'Erro ao remover agendamento do histórico', 'AppointmentController');
    }
  }

  /**
   * RF26 - Registrar Agendamento Manualmente
   * Permite que um barbeiro (apenas em sua própria agenda) ou o barbeiro chefe/admin
   * (em qualquer agenda de barbeiro disponível) registre um agendamento em nome de um
   * cliente que agendou fora do sistema (presencial, telefone ou WhatsApp).
   * O agendamento é criado diretamente com status "confirmed".
   */
  static async createManual(req, res) {
    try {
      if (!req.userId || !req.userRole) {
        return res.status(401).json({ success: false, message: 'Usuário não autenticado' });
      }
      if (!['barber', 'admin'].includes(req.userRole)) {
        return res.status(403).json({ success: false, message: 'Apenas barbeiros ou o barbeiro chefe podem registrar agendamentos manuais.' });
      }

      const { serviceIds, serviceId, date, time, barberId, clientId, clientName, clientPhone } = req.body;

      // 1. Resolve o barbeiro alvo da agenda
      let targetBarberId;
      if (req.userRole === 'barber') {
        if (barberId && String(barberId) !== String(req.userId)) {
          return res.status(403).json({ success: false, message: 'Barbeiros só podem registrar agendamentos em sua própria agenda.' });
        }
        targetBarberId = req.userId;
      } else {
        // barbeiro chefe (admin): pode direcionar para qualquer barbeiro disponível
        if (!barberId) {
          return res.status(400).json({ success: false, message: 'Selecione o barbeiro para o agendamento.' });
        }
        targetBarberId = barberId;
      }

      const appointment = await AppointmentService.createManual({
        barberId: targetBarberId,
        serviceIds,
        serviceId,
        date,
        time,
        clientId,
        clientName,
        clientPhone
      });

      return res.status(201).json({
        success: true,
        message: 'Agendamento manual registrado com sucesso.',
        data: appointment
      });
    } catch (error) {
      handleError(res, error, 'Erro ao registrar agendamento manual', 'AppointmentController');
    }
  }

  /**
   * RF26 (apoio) - Horários disponíveis para o registro manual
   * Retorna os horários livres da agenda do barbeiro autenticado (role "barber") ou do
   * barbeiro selecionado pelo barbeiro chefe (role "admin"), já descontando horários
   * ocupados, indisponibilidades ativas e o período de atendimento configurado do barbeiro.
   */
  static async getManualAvailableTimes(req, res) {
    try {
      if (!req.userId || !req.userRole) return res.status(401).json({ success: false, message: 'Usuário não autenticado' });
      if (!['barber', 'admin'].includes(req.userRole)) {
        return res.status(403).json({ success: false, message: 'Acesso negado' });
      }

      const { barberId } = req.params;
      const { date } = req.query;

      if (req.userRole === 'barber' && String(req.userId) !== String(barberId)) {
        return res.status(403).json({ success: false, message: 'Barbeiros só podem consultar sua própria agenda.' });
      }

      const { availableTimes } = await findDay(barberId, date);

      res.json({ success: true, data: { barberId, date, availableTimes } });
    } catch (error) {
      handleError(res, error, 'Erro ao buscar horários disponíveis para agendamento manual', 'AppointmentController');
    }
  }

  static async getBarberSchedule(req, res) {
    try {
      const { barberId, date } = req.params;

      if (!barberId) return res.status(400).json({ success: false, message: 'ID do barbeiro é obrigatório' });
      // Verifica autenticação/autorizações: apenas barbeiro dono da agenda ou admin
      if (!req.userId || !req.userRole) return res.status(401).json({ success: false, message: 'Usuário não autenticado' });
      if (req.userRole !== 'admin' && req.userRole !== 'barber') return res.status(403).json({ success: false, message: 'Acesso negado' });
      if (req.userRole === 'barber' && String(req.userId) !== String(barberId)) {
        return res.status(403).json({ success: false, message: 'Barbeiro só pode visualizar sua própria agenda' });
      }

      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return res.status(400).json({ success: false, message: 'Data inválida' });
      }

      const appointments = await Appointment.findByBarberAndDate(barberId, date);
      if (!appointments || appointments.length === 0) {
        return res.json({ success: true, message: 'Nenhum agendamento para a data selecionada', data: { barberId, date, scheduledAppointments: 0, appointments: [] } });
      }

      res.json({
        success: true,
        data: { barberId, date, scheduledAppointments: appointments.length, appointments }
      });
    } catch (error) {
      handleError(res, error, 'Erro ao obter agenda do barbeiro');
    }
  }

  static async getBarberScheduleByDateRange(req, res) {
    try {
      const { barberId } = req.params;
      const { startDate, endDate } = req.query;

      if (!barberId || !startDate || !endDate) {
        return res.status(400).json({ success: false, message: 'Faltam parâmetros' });
      }
      if (!isDate(startDate) || !isDate(endDate)) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Data inválida.');
      }

      // Verifica autenticação/autorizações: apenas barbeiro dono da agenda ou admin
      if (!req.userId || !req.userRole) return res.status(401).json({ success: false, message: 'Usuário não autenticado' });
      if (req.userRole !== 'admin' && req.userRole !== 'barber') return res.status(403).json({ success: false, message: 'Acesso negado' });
      if (req.userRole === 'barber' && String(req.userId) !== String(barberId)) {
        return res.status(403).json({ success: false, message: 'Barbeiro só pode visualizar sua própria agenda' });
      }

      if (startDate > endDate) {
        return res.status(400).json({ success: false, message: 'startDate maior que endDate' });
      }

      const appointments = await Appointment.findByBarberDateRange(barberId, startDate, endDate);
      const appointmentsByDate = {};
      
      appointments.forEach(apt => {
        if (!appointmentsByDate[apt.date]) appointmentsByDate[apt.date] = [];
        appointmentsByDate[apt.date].push(apt);
      });

      res.json({
        success: true,
        data: { barberId, startDate, endDate, totalAppointments: appointments.length, appointmentsByDate }
      });
    } catch (error) {
      handleError(res, error, 'Erro ao obter agenda (intervalo)');
    }
  }
}

module.exports = AppointmentController;