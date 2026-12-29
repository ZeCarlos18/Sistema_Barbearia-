const Notification = require('../models/Notification');
const Waitlist = require('../models/Waitlist');
const AvailabilityService = require('./AvailabilityService');
const { assertClientFree, validateRequest } = require('./bookingRules');
const { withAgenda } = require('./withAgenda');
const AppError = require('../utils/AppError');
const { slotOf } = require('../utils/scheduleHelper');
const { startOf } = require('../utils/shopTime');

class WaitlistService {
  /** Entrar na fila de um horário ocupado. */
  static async join({ userId, barberId, serviceIds, serviceId, date, time }) {
    const booking = await validateRequest({ barberId, serviceIds, serviceId, date, time });
    const { duration, mustEndByClosing } = booking;

    return withAgenda([barberId, userId], async (connection) => {
      // Só entra na fila de um horário tomado: o livre se agenda, e fora do expediente não há vaga
      const slot = await AvailabilityService.getSlot(
        { barberId, date, time, duration, mustEndByClosing },
        connection
      );
      if (slot.status === 'available') {
        throw new AppError(400, 'VALIDATION_ERROR', 'Este horário está disponível. Faça o agendamento diretamente.');
      }
      if (slot.status !== 'occupied') throw AvailabilityService.refusal(slot, duration);

      await assertClientFree({ userId, date, time, duration }, connection);
      if (await Waitlist.findByUserBarberDateTime(userId, barberId, date, time, connection)) {
        throw new AppError(409, 'ALREADY_EXISTS', 'Você já está na fila de espera para este horário.');
      }

      return Waitlist.create({ userId, barberId, booking, date, time }, connection);
    });
  }

  /** Entrada da fila, só para quem é dono dela. */
  static async findOwnEntry(id, userId) {
    const entry = await Waitlist.findById(id);
    if (!entry) throw new AppError(404, 'NOT_FOUND', 'Entrada na fila não encontrada.');
    if (entry.user_id !== userId) throw new AppError(403, 'FORBIDDEN', 'Acesso negado.');
    return entry;
  }

  /**
   * Oferecer os horários livres de um dia a quem espera por eles. Chamar depois de liberar um
   * período da agenda. Cada horário vai para o primeiro da fila cujos serviços cabem nele, e a
   * oferta reserva o horário até a resposta ou o fim do prazo.
   * @param {Number} barberId - ID do barbeiro
   * @param {String} date - Data no formato YYYY-MM-DD
   * @param {Object} connection - Conexão de withAgenda, com a agenda do barbeiro reservada
   */
  static async offerFreeSlots(barberId, date, connection) {
    for (const { time } of await Waitlist.getWaitlistSlots(barberId, date, connection)) {
      if (startOf({ date, time }) <= new Date()) continue;

      for (const entry of await Waitlist.getFullWaitlist(barberId, date, time, connection)) {
        const { status } = await AvailabilityService.getSlot({
          barberId,
          date,
          time,
          duration: entry.service_duration,
          mustEndByClosing: entry.service_ids.length > 1
        }, connection);
        if (status !== 'available') continue;

        await this.offer({ ...entry, barber_id: barberId }, connection);
        break;
      }
    }
  }

  static async offer(entry, connection) {
    const { date, time } = slotOf(entry);

    await Waitlist.notifyEntry(entry.id, connection);
    await Notification.create({
      userId: entry.user_id,
      barberId: entry.barber_id,
      type: 'waitlist_notified',
      title: 'Sua vez na fila de espera!',
      message: `Uma vaga abriu para as ${time} do dia ${date}. Você tem ${Waitlist.OFFER_MINUTES} minutos para confirmar ou recusar.`,
      waitlistEntryId: entry.id
    }, connection);
  }

  /** Recusa a resposta a uma oferta que já terminou. */
  static assertOpenOffer({ status }) {
    if (status === 'expired') {
      throw new AppError(409, 'OFFER_EXPIRED', 'O tempo para responder a esta vaga acabou.');
    }
    if (status !== 'notified') {
      throw new AppError(409, 'INVALID_STATUS', 'Esta vaga não está mais disponível.');
    }
  }

  /** Encerrar uma oferta e passar a vaga adiante. */
  static async closeOffer(entry, status, connection) {
    await Waitlist.updateStatus(entry.id, status, connection);
    await this.offerFreeSlots(entry.barber_id, slotOf(entry).date, connection);
  }

  static async refuse(id, userId) {
    const entry = await this.findOwnEntry(id, userId);

    await withAgenda([entry.barber_id], async (connection) => {
      this.assertOpenOffer(await Waitlist.findById(id, connection));
      await this.closeOffer(entry, 'cancelled', connection);
    });
  }

  /** Sair da fila antes de receber uma oferta. */
  static async leave(id, userId) {
    const entry = await this.findOwnEntry(id, userId);

    await withAgenda([entry.barber_id], async (connection) => {
      const { status } = await Waitlist.findById(id, connection);
      if (status !== 'waiting') {
        throw new AppError(409, 'INVALID_STATUS', 'Esta entrada na fila não pode ser cancelada.');
      }
      await Waitlist.updateStatus(id, 'cancelled', connection);
    });
  }
}

module.exports = WaitlistService;
