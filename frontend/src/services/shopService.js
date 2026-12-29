import { mergeDay } from '../utils/schedule';
import { getAppointmentsByDate, getBarberSchedule } from './appointmentService';
import { getBlocks, getWorkingHours } from './availabilityService';
import { getBarbers, getServices } from './bookingService';

/** Quem saiu da equipe mas ainda tem cliente no dia continua aparecendo para o chefe. */
function withFormerBarbers(barbers, appointments) {
  const known = new Map(barbers.map((barber) => [barber.id, barber]));
  appointments.forEach(({ barber_id: id, barber_name: name, status }) => {
    if (!known.has(id) && status !== 'cancelled') known.set(id, { id, name });
  });
  return [...known.values()];
}

/**
 * O dia da barbearia, barbeiro por barbeiro. A rota do dia traz todos os status, mas não a
 * duração nem o telefone: a duração vem dos serviços e o telefone, da agenda de cada um.
 */
export async function getShopDay(date) {
  const [barbers, found, services] = await Promise.all([
    getBarbers(),
    getAppointmentsByDate(date),
    getServices(),
  ]);
  const durations = new Map(services.map((service) => [service.id, service.duration]));
  const all = found.map((item) => ({ ...item, service_duration: durations.get(item.service_id) }));

  return Promise.all(
    withFormerBarbers(barbers, all).map(async (barber) => {
      const [schedule, blocks, hours] = await Promise.all([
        getBarberSchedule(barber.id, date),
        getBlocks(barber.id),
        getWorkingHours(barber.id),
      ]);
      const others = all.filter((item) => item.barber_id === barber.id);
      return { ...barber, blocks, hours, appointments: mergeDay(schedule, others, date) };
    }),
  );
}
