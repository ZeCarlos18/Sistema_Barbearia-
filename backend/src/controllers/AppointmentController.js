const Appointment = require('../models/Appointment');
const Waitlist = require('../models/Waitlist');
const Notification = require('../models/Notification');
const AppointmentService = require('../services/AppointmentService');
const AvailabilityService = require('../services/AvailabilityService');
const { withAgenda } = require('../services/withAgenda');
const AppError = require('../utils/AppError');
const { isDate, isId } = require('../utils/validation');
const { handleError } = require('../utils/errorHandler')

/** Horários livres de um barbeiro numa data, depois de conferir os dois. */
const findDay = (barberId, date) => {
  if (!isId(barberId) || !isDate(date)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Barbeiro ou data inválidos.');
  }
  return AvailabilityService.getDay(barberId, date);
};

class AppointmentController {
/**
   * Criar novo agendamento
   */
  static async create(req, res) {
    try {
      if (!req.userId) return res.status(401).json({ success: false, message: 'Usuário não autenticado' });

      // O userId sempre vem do token autenticado, nunca do corpo da requisição:
      // isso impede que alguém crie agendamentos em nome de outro usuário.
      const { barberId, serviceId, date, time } = req.body;
      const appointment = await AppointmentService.createForClient({
        userId: req.userId,
        barberId,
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
      const appointments = await Appointment.findAll();
      res.json({ success: true, data: appointments });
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
      const appointments = await Appointment.findByUserId(req.userId);
      res.json({ success: true, data: appointments });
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
      if (!req.userId || !req.userRole) return res.status(401).json({ success: false, message: 'Usuário não autenticado' });
      if (!['admin', 'barber'].includes(req.userRole)) {
        return res.status(403).json({ success: false, message: 'Acesso negado' });
      }

      const { id } = req.params;
      const { status } = req.body;

      const validStatuses = ['pending', 'confirmed', 'completed', 'cancelled'];
      if (!validStatuses.includes(status)) {
        return res.status(400).json({ success: false, message: 'Status inválido.' });
      }

      const existing = await Appointment.findById(id);
      if (!existing) return res.status(404).json({ success: false, message: 'Agendamento não encontrado' });
      if (req.userRole === 'barber' && String(existing.barber_id) !== String(req.userId)) {
        return res.status(403).json({ success: false, message: 'Barbeiro só pode alterar agendamentos da própria agenda' });
      }

      const appointment = await Appointment.updateStatus(id, status);
      res.json({ success: true, data: appointment });
    } catch (error) {
      handleError(res, error, 'Erro ao atualizar status');
    }
  }

  static async confirm(req, res) {
    try {
      if (!req.userId || !req.userRole) return res.status(401).json({ success: false, message: 'Usuário não autenticado' });
      if (!['admin', 'barber'].includes(req.userRole)) {
        return res.status(403).json({ success: false, message: 'Acesso negado' });
      }

      const { id } = req.params;
      const existing = await Appointment.findById(id);
      if (!existing) return res.status(404).json({ success: false, message: 'Agendamento não encontrado' });
      if (req.userRole === 'barber' && String(existing.barber_id) !== String(req.userId)) {
        return res.status(403).json({ success: false, message: 'Barbeiro só pode confirmar agendamentos da própria agenda' });
      }

      const appointment = await Appointment.updateStatus(id, 'confirmed');
      res.json({ success: true, data: appointment });
    } catch (error) {
      handleError(res, error, 'Erro ao confirmar agendamento');
    }
  }

  static async cancel(req, res) {
    try {
      if (!req.userId || !req.userRole) return res.status(401).json({ success: false, message: 'Usuário não autenticado' });

      const { id } = req.params;
      const appointment = await Appointment.findById(id);
      if (!appointment) return res.status(404).json({ success: false, message: 'Agendamento não encontrado' });

      const isOwner = String(appointment.user_id) === String(req.userId);
      const isAssignedBarber = req.userRole === 'barber' && String(appointment.barber_id) === String(req.userId);
      const isAdmin = req.userRole === 'admin';
      if (!isOwner && !isAssignedBarber && !isAdmin) {
        return res.status(403).json({ success: false, message: 'Você só pode cancelar seus próprios agendamentos' });
      }

      if (appointment.status !== 'confirmed' && appointment.status !== 'pending') {
        return res.status(409).json({ success: false, message: 'Este agendamento não pode ser cancelado.' });
      }

      let dateStr = appointment.date;
      if (appointment.date instanceof Date) {
        dateStr = appointment.date.toISOString().split('T')[0];
      }
      
      const appointmentDateTime = new Date(`${dateStr}T${appointment.time}`);
      const hoursUntilAppointment = (appointmentDateTime - new Date()) / (1000 * 60 * 60);

      // Verifica se o agendamento já passou (horas negativas ou zero)
      if (hoursUntilAppointment <= 0) {
        return res.status(400).json({ success: false, message: 'Este agendamento já passou e não pode ser cancelado.' });
      }

      // Verifica as 24 horas de antecedência
      if (hoursUntilAppointment < 24) {
        return res.status(409).json({ success: false, message: 'Não é possível cancelar com menos de 24 horas de antecedência.' });
      }

      const appointmentTime = typeof appointment.time === 'string'
        ? appointment.time.substring(0, 5)
        : `${String(appointment.time.getHours()).padStart(2, '0')}:${String(appointment.time.getMinutes()).padStart(2, '0')}`;

      const canceledAppointment = await withAgenda([appointment.barber_id], async (connection) => {
        // Outro pedido pode ter mudado o agendamento enquanto este esperava a vez
        const current = await Appointment.findById(id, connection);
        if (!['pending', 'confirmed'].includes(current?.status)) {
          throw new AppError(409, 'INVALID_STATUS', 'Este agendamento não pode ser cancelado.');
        }

        const canceled = await Appointment.updateStatus(id, 'cancelled', connection);

        // Notificar o próximo na fila de espera para este slot
        const nextInQueue = await Waitlist.getFirstWaiting(appointment.barber_id, dateStr, appointmentTime, connection);
        if (nextInQueue) {
          const timeoutMinutes = parseInt(process.env.WAITLIST_TIMEOUT_MINUTES) || 15;
          await Waitlist.notifyEntry(nextInQueue.id, connection);
          await Notification.create({
            userId: nextInQueue.user_id,
            barberId: appointment.barber_id,
            type: 'waitlist_notified',
            channel: 'push',
            title: 'Sua vez na fila de espera!',
            message: `Uma vaga abriu para as ${appointmentTime} do dia ${dateStr}. Você tem ${timeoutMinutes} minutos para confirmar ou recusar.`,
            relatedAppointmentId: null,
            status: 'unread'
          }, connection);
        }

        return canceled;
      });

      res.json({ success: true, message: 'Agendamento cancelado com sucesso.', data: canceledAppointment });
    } catch (error) {
      handleError(res, error, 'Erro ao cancelar agendamento');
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

      const { serviceId, date, time, barberId, clientId, clientName, clientPhone } = req.body;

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
      const { barberId } = req.params;
      let { date } = req.params;

      if (!barberId) return res.status(400).json({ success: false, message: 'ID do barbeiro é obrigatório' });
      // Verifica autenticação/autorizações: apenas barbeiro dono da agenda ou admin
      if (!req.userId || !req.userRole) return res.status(401).json({ success: false, message: 'Usuário não autenticado' });
      if (req.userRole !== 'admin' && req.userRole !== 'barber') return res.status(403).json({ success: false, message: 'Acesso negado' });
      if (req.userRole === 'barber' && String(req.userId) !== String(barberId)) {
        return res.status(403).json({ success: false, message: 'Barbeiro só pode visualizar sua própria agenda' });
      }
      if (!date) date = new Date().toISOString().split('T')[0];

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

      // Verifica autenticação/autorizações: apenas barbeiro dono da agenda ou admin
      if (!req.userId || !req.userRole) return res.status(401).json({ success: false, message: 'Usuário não autenticado' });
      if (req.userRole !== 'admin' && req.userRole !== 'barber') return res.status(403).json({ success: false, message: 'Acesso negado' });
      if (req.userRole === 'barber' && String(req.userId) !== String(barberId)) {
        return res.status(403).json({ success: false, message: 'Barbeiro só pode visualizar sua própria agenda' });
      }

      if (new Date(startDate) > new Date(endDate)) {
        return res.status(400).json({ success: false, message: 'startDate maior que endDate' });
      }

      const appointments = await Appointment.findByBarberDateRange(barberId, startDate, endDate);
      const appointmentsByDate = {};
      
      appointments.forEach(apt => {
        const dateStr = apt.date instanceof Date ? apt.date.toISOString().split('T')[0] : apt.date;
        if (!appointmentsByDate[dateStr]) appointmentsByDate[dateStr] = [];
        appointmentsByDate[dateStr].push(apt);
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