const Appointment = require('../models/Appointment');
const Notification = require('../models/Notification');
const Reminder = require('../models/Reminder');
const Service = require('../models/Service');
const User = require('../models/User');
const Waitlist = require('../models/Waitlist');
const AvailabilityService = require('./AvailabilityService');
const WaitlistService = require('./WaitlistService');
const { assertClientFree, assertFuture, validateRequest } = require('./bookingRules');
const { withAgenda } = require('./withAgenda');
const AppError = require('../utils/AppError');
const { combineServices } = require('../utils/combineServices');
const { slotOf, toMinutes, toTime } = require('../utils/scheduleHelper');
const { startOf } = require('../utils/shopTime');
const { isDate, isId, isTime } = require('../utils/validation');

const CLIENT_NAME = /^[A-Za-zÀ-ÖØ-öø-ÿ\s]+$/;
const CLIENT_NOTICE_HOURS = 24;

// De quais status um agendamento pode ir para cada um
const ALLOWED_FROM = {
  confirmed: ['pending', 'confirmed'],
  completed: ['confirmed'],
  no_show: ['confirmed'],
  cancelled: ['pending', 'confirmed']
};

const isManager = (actor, appointment) =>
  actor.role === 'admin' ||
  (actor.role === 'barber' && String(appointment.barber_id) === String(actor.id));

const isOwner = (actor, appointment) => String(appointment.user_id) === String(actor.id);

/** Nome e telefone de um cliente sem cadastro. Telefone fora do padrão é ignorado. */
function parseNewClient({ clientName, clientPhone }) {
  const name = typeof clientName === 'string' ? clientName.trim() : '';
  if (!name) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Informe o cliente por um cadastro existente (clientId) ou pelo nome.');
  }
  if (!CLIENT_NAME.test(name)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Nome do cliente inválido: utilize apenas letras e espaços.');
  }

  const phone = String(clientPhone ?? '').replace(/\D/g, '');
  return { name, phone: /^\d{10,11}$/.test(phone) ? phone : null };
}

/** Recusa a mudança que o status atual não permite. */
function assertCanBecome(status, appointment, message) {
  if (!ALLOWED_FROM[status].includes(appointment.status)) {
    throw new AppError(409, 'INVALID_STATUS', message);
  }
}

/**
 * Mudar um agendamento com a agenda dele reservada
 * @param {Number} id - ID do agendamento
 * @param {Function} fn - Recebe o agendamento, lido já na vez deste pedido, e a conexão
 * @param {Object} options - withClient: reserva também a agenda do cliente
 */
async function onAppointment(id, fn, { withClient = false } = {}) {
  const load = async (db) => {
    const appointment = isId(id) ? await Appointment.findById(id, db) : null;
    if (!appointment) throw new AppError(404, 'NOT_FOUND', 'Agendamento não encontrado.');
    return appointment;
  };

  const { barber_id: barberId, user_id: userId } = await load();
  return withAgenda(withClient ? [barberId, userId] : [barberId], async (connection) =>
    fn(await load(connection), connection)
  );
}

class AppointmentService {
  /**
   * Marcar um horário livre. Todo agendamento novo passa por aqui
   * @param {Object} request - {userId, barberId, booking, date, time, ignoreOfferId}, com booking
   *   de combineServices
   * @param {Object} connection - Conexão de withAgenda, com a agenda do barbeiro reservada
   */
  static async book({ userId, barberId, booking, date, time, ignoreOfferId }, connection) {
    const { duration, mustEndByClosing } = booking;
    await AvailabilityService.assertAvailable(
      { barberId, date, time, duration, mustEndByClosing, ignoreOfferId },
      connection
    );

    return Appointment.create({ userId, barberId, booking, date, time }, connection);
  }

  /** Agendamento feito pelo próprio cliente. */
  static async createForClient({ userId, barberId, serviceIds, serviceId, date, time }) {
    const booking = await validateRequest({ barberId, serviceIds, serviceId, date, time });

    return withAgenda([barberId, userId], async (connection) => {
      await assertClientFree({ userId, date, time, duration: booking.duration }, connection);
      return this.book({ userId, barberId, booking, date, time }, connection);
    });
  }

  /** Registro feito pelo barbeiro ou pelo chefe (RF26), para um cliente com ou sem cadastro. */
  static async createManual({ barberId, serviceIds, serviceId, date, time, clientId, clientName, clientPhone }) {
    const booking = await validateRequest({ barberId, serviceIds, serviceId, date, time });

    const registered = clientId ? await User.findById(clientId) : null;
    if (clientId && !registered?.active) {
      throw new AppError(404, 'NOT_FOUND', 'Cliente informado não encontrado.');
    }
    const newClient = clientId ? null : parseNewClient({ clientName, clientPhone });

    return withAgenda(registered ? [barberId, registered.id] : [barberId], async (connection) => {
      const client = registered || (await User.findOrCreateClient(newClient, connection));
      const appointment = await this.book({ userId: client.id, barberId, booking, date, time }, connection);

      return { ...appointment, client: { id: client.id, name: client.name, phone: client.phone } };
    });
  }

  /** Aceite da vaga oferecida pela fila de espera. */
  static async createFromOffer(entryId, userId) {
    const entry = await WaitlistService.findOwnEntry(entryId, userId);
    const booking = combineServices(await Service.findByIds(entry.service_ids));
    const { date, time } = slotOf(entry);

    const { appointment, refusal } = await withAgenda([entry.barber_id, userId], async (connection) => {
      const offer = await Waitlist.findById(entryId, connection);
      WaitlistService.assertOpenOffer(offer);

      try {
        if (offer.expires_at < new Date()) WaitlistService.assertOpenOffer({ status: 'expired' });
        await assertClientFree({ userId, date, time, duration: booking.duration }, connection);

        const created = await this.book(
          { userId, barberId: entry.barber_id, booking, date, time, ignoreOfferId: entry.id },
          connection
        );
        await Waitlist.updateStatus(entryId, 'converted', connection);
        return { appointment: created };
      } catch (error) {
        if (!(error instanceof AppError)) throw error;

        // A oferta não vale mais. O encerramento dela é gravado, e a recusa sai depois
        await WaitlistService.closeOffer(entry, 'expired', connection);
        return { refusal: error };
      }
    });

    if (refusal) throw refusal;
    return appointment;
  }

  /**
   * Confirmar, concluir, marcar falta ou cancelar. Só o barbeiro do agendamento e o admin
   * @param {Object} actor - {id, role} de quem fez o pedido
   */
  static async changeStatus(id, status, actor) {
    if (!Object.hasOwn(ALLOWED_FROM, status)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Status inválido.');
    }

    return onAppointment(id, async (appointment, connection) => {
      if (!isManager(actor, appointment)) {
        throw new AppError(403, 'FORBIDDEN', 'Barbeiro só pode alterar agendamentos da própria agenda.');
      }
      if (status === 'cancelled') return this.cancelAppointment(appointment, actor, connection);

      assertCanBecome(status, appointment, 'O status atual do agendamento não permite esta mudança.');
      if (status !== 'confirmed' && startOf(appointment) > new Date()) {
        throw new AppError(409, 'INVALID_STATUS', 'Este atendimento ainda não começou.');
      }

      return Appointment.updateStatus(id, status, connection);
    });
  }

  /** Cancelamento pelo cliente, pelo barbeiro do agendamento ou pelo admin. */
  static async cancel(id, actor) {
    return onAppointment(id, (appointment, connection) => {
      if (!isManager(actor, appointment) && !isOwner(actor, appointment)) {
        throw new AppError(403, 'FORBIDDEN', 'Você só pode cancelar seus próprios agendamentos.');
      }
      return this.cancelAppointment(appointment, actor, connection);
    });
  }

  static async cancelAppointment(appointment, actor, connection) {
    assertCanBecome('cancelled', appointment, 'Este agendamento não pode ser cancelado.');

    if (!isManager(actor, appointment)) {
      if (startOf(appointment) <= new Date()) {
        throw new AppError(400, 'PAST_TIME', 'Este agendamento já passou e não pode ser cancelado.');
      }
      this.assertClientNotice(appointment, 'cancelar');
    }

    const cancelled = await Appointment.updateStatus(appointment.id, 'cancelled', connection);

    const { date, time } = slotOf(appointment);
    if (!isOwner(actor, appointment)) {
      await Notification.create({
        userId: appointment.user_id,
        barberId: appointment.barber_id,
        type: 'appointment_cancelled',
        title: 'Seu agendamento foi cancelado',
        message: `Seu agendamento de ${appointment.service_name} com ${appointment.barber_name} em ${date} às ${time} foi cancelado pela barbearia.`,
        relatedAppointmentId: appointment.id
      }, connection);
    }
    await WaitlistService.offerFreeSlots(appointment.barber_id, date, connection);

    return cancelled;
  }

  /** O cliente só muda o próprio horário com antecedência. O barbeiro e o admin não têm esse limite. */
  static assertClientNotice(appointment, action) {
    const hoursLeft = (startOf(appointment) - new Date()) / (1000 * 60 * 60);
    if (hoursLeft < CLIENT_NOTICE_HOURS) {
      throw new AppError(
        409,
        'TOO_LATE',
        `Não é possível ${action} com menos de ${CLIENT_NOTICE_HOURS} horas de antecedência.`
      );
    }
  }

  /** Mudar a data e a hora do mesmo agendamento. Cliente, barbeiro, serviços e preço ficam iguais. */
  static async reschedule(id, { date, time }, actor) {
    if (!isDate(date) || !isTime(time)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Informe data e horário válidos.');
    }
    assertFuture({ date, time });

    return onAppointment(id, async (appointment, connection) => {
      const { barber_id: barberId, user_id: userId } = appointment;

      if (!isManager(actor, appointment) && !isOwner(actor, appointment)) {
        throw new AppError(403, 'FORBIDDEN', 'Você só pode remarcar seus próprios agendamentos.');
      }
      if (!['pending', 'confirmed'].includes(appointment.status)) {
        throw new AppError(409, 'INVALID_STATUS', 'Este agendamento não pode ser remarcado.');
      }
      if (!isManager(actor, appointment)) this.assertClientNotice(appointment, 'remarcar');

      const before = slotOf(appointment);
      if (before.date === date && before.time === time) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Escolha um horário diferente do atual.');
      }

      const duration = appointment.service_duration;
      await assertClientFree({
        userId,
        date,
        time,
        duration,
        ignoreAppointmentId: appointment.id,
        who: isOwner(actor, appointment) ? 'Você' : 'O cliente'
      }, connection);
      await AvailabilityService.assertAvailable({
        barberId,
        date,
        time,
        duration,
        mustEndByClosing: appointment.service_ids.length > 1,
        ignoreAppointmentId: appointment.id
      }, connection);

      const rescheduled = await Appointment.reschedule(
        appointment.id,
        { date, time, endTime: toTime(toMinutes(time) + duration) },
        connection
      );

      // O lembrete já enviado fala do horário antigo; sem ele, o novo horário ganha outro
      await Reminder.clear(appointment.id, connection);
      if (!isOwner(actor, appointment)) {
        await Notification.create({
          userId,
          barberId,
          type: 'appointment_rescheduled',
          title: 'Seu agendamento foi remarcado',
          message: `Seu agendamento de ${appointment.service_name} com ${appointment.barber_name} mudou de ${before.date} às ${before.time} para ${date} às ${time}.`,
          relatedAppointmentId: appointment.id
        }, connection);
      }
      await WaitlistService.offerFreeSlots(barberId, before.date, connection);

      return rescheduled;
    }, { withClient: true });
  }
}

module.exports = AppointmentService;
