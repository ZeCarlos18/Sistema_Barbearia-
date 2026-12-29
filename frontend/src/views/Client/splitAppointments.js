import { isPast, parseMoment } from '../../utils/dateUtils';

const isOpen = ({ status }) => status === 'pending' || status === 'confirmed';
const moment = ({ date, time }) => parseMoment(date, time);

/** Próximos em ordem de chegada; histórico do mais recente para o mais antigo. */
export function splitAppointments(appointments) {
  const upcoming = appointments
    .filter((item) => isOpen(item) && !isPast(item.date, item.time))
    .sort((a, b) => moment(a) - moment(b));
  const history = appointments
    .filter((item) => !upcoming.includes(item))
    .sort((a, b) => moment(b) - moment(a));
  return { upcoming, history };
}
