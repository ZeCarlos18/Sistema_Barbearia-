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
  if (slots.length === 0) return { slots, blocks: [], appointments: [], offers: [] };

  const blocks = await Unavailability.findActiveUnavailabilities(barberId, date, null, db);
  const appointments = await Appointment.findBusyPeriods(barberId, date, db);
  const offers = await Waitlist.findOfferedPeriods(barberId, date, db);

  return {
    slots,
    blocks: [...breaksBetween(periods), ...blocks.map(blockPeriod)],
    appointments: appointments.map(toPeriod),
    offers: offers.map(toPeriod)
  };
}

function statusOf(day, start, duration, { ignoreOfferId, ignoreAppointmentId } = {}) {
  const clashes = (period) => overlaps(start, start + duration, period.start, period.end);
  const taken = (periods, ignoredId) => periods.some((period) => period.id !== ignoredId && clashes(period));

  if (day.blocks.some(clashes)) return 'blocked';
  if (taken(day.appointments, ignoreAppointmentId) || taken(day.offers, ignoreOfferId)) return 'occupied';
  return 'available';
}

/**
 * Regra única de horários da barbearia. O agendamento do cliente, o registro manual, a fila de
 * espera e a consulta de horários passam por aqui.
 */
class AvailabilityService {
  /**
   * Situação de cada horário do dia para um atendimento de `duration` minutos
   * @returns {Object} { closed, slots, availableTimes }; em slots, { time, status }, com status
   *   available, occupied ou blocked
   */
  static async getDay(barberId, date, duration = SLOT_MINUTES, db) {
    const day = await loadDay(barberId, date, db);
    const slots = day.slots.map((start) => ({
      time: toTime(start),
      status: statusOf(day, start, duration)
    }));

    return {
      closed: slots.length === 0,
      slots,
      availableTimes: slots.filter(({ status }) => status === 'available').map(({ time }) => time)
    };
  }

  /**
   * Situação de um horário específico. ignoreOfferId e ignoreAppointmentId deixam de fora a
   * oferta que está sendo aceita e o agendamento que está mudando de horário
   * @returns {String} available, occupied, blocked ou closed (fora dos horários de atendimento)
   */
  static async getStatus({ barberId, date, time, duration, ...ignored }, db) {
    const day = await loadDay(barberId, date, db);
    const start = toMinutes(time);

    return day.slots.includes(start) ? statusOf(day, start, duration, ignored) : 'closed';
  }

  /** Recusa o horário que não estiver livre. */
  static async assertAvailable(request, db) {
    const status = await this.getStatus(request, db);

    if (status === 'occupied') {
      throw new AppError(409, 'SLOT_TAKEN', 'Este horário já está ocupado.');
    }
    if (status !== 'available') {
      throw new AppError(409, 'BARBER_UNAVAILABLE', 'O barbeiro não atende neste dia ou horário.');
    }
  }
}

module.exports = AvailabilityService;
