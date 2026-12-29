const Appointment = require('../models/Appointment');
const BarberAvailability = require('../models/BarberAvailability');
const Unavailability = require('../models/Unavailability');
const Waitlist = require('../models/Waitlist');
const AppError = require('../utils/AppError');
const {
  SLOT_MINUTES,
  blockPeriod,
  breaksBetween,
  overlaps,
  slotsIn,
  toMinutes,
  toTime,
  workingPeriods
} = require('../utils/scheduleHelper');

const toPeriod = (row) => ({
  id: row.id,
  start: toMinutes(row.start_time),
  end: toMinutes(row.end_time)
});

/** Horários em que o barbeiro atende no dia e os períodos em que ele não pode atender mais ninguém. */
async function loadDay(barberId, date, db) {
  const barber = await BarberAvailability.findBarber(barberId, db);
  if (!barber) throw new AppError(404, 'NOT_FOUND', 'Barbeiro não encontrado.');

  const periods = barber.active ? workingPeriods(barber.working_hours, date) : [];
  const slots = periods.flatMap(slotsIn);
  if (slots.length === 0) return { slots };

  const blocks = await Unavailability.findActiveUnavailabilities(barberId, date, null, db);
  const appointments = await Appointment.findBusyPeriods(barberId, date, db);
  const offers = await Waitlist.findOfferedPeriods(barberId, date, db);

  return {
    slots,
    closing: periods[periods.length - 1].end,
    blocks: [...breaksBetween(periods), ...blocks.map(blockPeriod)],
    appointments: appointments.map(toPeriod),
    offers: offers.map(toPeriod)
  };
}

/** Situação de um horário do dia para um atendimento, como em getSlot. */
function checkSlot(day, start, { duration, mustEndByClosing, ignoreOfferId, ignoreAppointmentId }) {
  const blocks = mustEndByClosing ? [...day.blocks, { start: day.closing, end: Infinity }] : day.blocks;
  const taken = [
    ...day.appointments.filter(({ id }) => id !== ignoreAppointmentId),
    ...day.offers.filter(({ id }) => id !== ignoreOfferId)
  ];
  const clashes = (period) => overlaps(start, start + duration, period.start, period.end);

  if (![...blocks, ...taken].some(clashes)) return { status: 'available' };

  const status = blocks.some(clashes) ? 'blocked' : 'occupied';
  const ahead = [...blocks, ...taken].filter(({ end }) => end > start);
  const freeMinutes = Math.min(...ahead.map((period) => period.start)) - start;
  return freeMinutes > 0 ? { status, freeMinutes } : { status };
}

/**
 * Regra única de horários da barbearia. O agendamento do cliente, o registro manual, a fila de
 * espera e a consulta de horários passam por aqui.
 */
class AvailabilityService {
  /**
   * Situação de cada horário do dia para um atendimento
   * @param {Object} visit - { duration, mustEndByClosing }, como em combineServices
   * @returns {Object} { closed, slots, availableTimes }; em slots, { time, status, freeMinutes },
   *   com status available, occupied ou blocked e freeMinutes como em getSlot
   */
  static async getDay(barberId, date, visit = { duration: SLOT_MINUTES }) {
    const day = await loadDay(barberId, date);
    const slots = day.slots.map((start) => ({ time: toTime(start), ...checkSlot(day, start, visit) }));

    return {
      closed: slots.length === 0,
      slots,
      availableTimes: slots.filter(({ status }) => status === 'available').map(({ time }) => time)
    };
  }

  /**
   * Situação de um horário específico
   * @param {Object} request - { barberId, date, time, duration, mustEndByClosing }. ignoreOfferId e
   *   ignoreAppointmentId deixam de fora a oferta que está sendo aceita e o agendamento que está
   *   mudando de horário
   * @returns {Object} status: available, occupied, blocked ou closed (fora dos horários de
   *   atendimento). freeMinutes só vem quando o barbeiro está livre nessa hora, mas o atendimento
   *   não cabe até o próximo compromisso
   */
  static async getSlot({ barberId, date, time, ...visit }, db) {
    const day = await loadDay(barberId, date, db);
    const start = toMinutes(time);

    return day.slots.includes(start) ? checkSlot(day, start, visit) : { status: 'closed' };
  }

  /** Recusa o horário que não estiver livre. */
  static async assertAvailable(request, db) {
    const slot = await this.getSlot(request, db);
    if (slot.status !== 'available') throw this.refusal(slot, request.duration);
  }

  /** O erro que explica por que um atendimento de `duration` minutos não cabe no horário. */
  static refusal({ status, freeMinutes }, duration) {
    const tooShort = freeMinutes
      && `Não dá tempo: o barbeiro tem ${freeMinutes} min livres a partir deste horário, e o atendimento leva ${duration} min.`;

    return status === 'occupied'
      ? new AppError(409, 'SLOT_TAKEN', tooShort || 'Este horário já está ocupado.')
      : new AppError(409, 'BARBER_UNAVAILABLE', tooShort || 'O barbeiro não atende neste dia ou horário.');
  }
}

module.exports = AvailabilityService;
