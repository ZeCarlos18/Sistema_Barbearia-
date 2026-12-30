import { mergeDay } from '../utils/schedule';
import { getAppointmentsByDate, getBarberSchedule } from './appointmentService';
import { getBlocks, getWorkingHours } from './availabilityService';
import { getBarbers } from './bookingService';

/** Quem saiu da equipe mas ainda tem cliente no dia continua aparecendo para o chefe. */
function withFormerBarbers(barbers, appointments) {
  const known = new Map(barbers.map((barber) => [barber.id, barber]));
  appointments.forEach(({ barber_id: id, barber_name: name, status }) => {
    if (!known.has(id) && status !== 'cancelled') known.set(id, { id, name });
  });
  return [...known.values()];
}

/**
 * O dia da barbearia, barbeiro por barbeiro. A rota do dia traz quem já saiu da equipe; o
 * telefone do cliente só vem na agenda de cada um.
 */
export async function getShopDay(date) {
  const [barbers, all] = await Promise.all([getBarbers(), getAppointmentsByDate(date)]);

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
