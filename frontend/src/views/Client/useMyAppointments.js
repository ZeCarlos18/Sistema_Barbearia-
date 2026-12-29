import usePagedList from '../../hooks/usePagedList';
import useAsync from '../../hooks/useAsync';
import { getMyAppointments } from '../../services/appointmentService';
import { getMyWaitlist } from '../../services/waitlistService';
import { isPast } from '../../utils/dateUtils';
import { splitAppointments } from './splitAppointments';

/** O próximo horário é o último dos futuros: só para de buscar ao chegar num que já passou. */
function stillInFuture(items) {
  const { date, time } = items[items.length - 1];
  return !isPast(date, time);
}

/** Horários e fila do cliente, no formato que AsyncView espera. `list` controla o "Mostrar mais". */
export default function useMyAppointments() {
  const list = usePagedList(getMyAppointments, stillInFuture);
  const waitlist = useAsync(getMyWaitlist);

  return {
    list,
    data:
      list.data && waitlist.data
        ? { ...splitAppointments(list.data.items), waitlist: waitlist.data }
        : null,
    error: list.error || waitlist.error,
    reload() {
      list.reload();
      waitlist.reload();
    },
  };
}
