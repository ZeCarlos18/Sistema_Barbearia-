import { useCallback, useState } from 'react';
import useAsync from '../../hooks/useAsync';
import useSubmit from '../../hooks/useSubmit';
import { rescheduleAppointment } from '../../services/appointmentService';
import { getWorkingHours } from '../../services/availabilityService';
import { formatRelativeDay, formatTicketDay, formatTime, toDay, todayISO } from '../../utils/dateUtils';
import { isWorkingDay } from '../../utils/schedule';
import DayPicker from '../DayPicker/DayPicker';
import DaySlots from '../SlotGrid/DaySlots';
import Button from '../ui/Button';
import Modal from '../ui/Modal';
import Notice from '../ui/Notice';
import { AsyncView } from '../ui/States';

/** Muda só o dia e a hora do agendamento, numa chamada só (C-01). */
export default function RescheduleDialog({ appointment, onDone, onClose }) {
  const { barber_id: barberId, service_ids: serviceIds } = appointment;
  const [date, setDate] = useState(() => {
    const day = toDay(appointment.date);
    return day < todayISO() ? todayISO() : day;
  });
  const [time, setTime] = useState('');
  const [refresh, setRefresh] = useState(0);
  const loadHours = useCallback(() => getWorkingHours(barberId), [barberId]);
  const hours = useAsync(loadHours);

  const { submit, pending, error } = useSubmit(async () => {
    try {
      await rescheduleAppointment(appointment.id, { date, time });
    } catch (failure) {
      // O horário pode ter sido ocupado agora: mostra a grade atual.
      if (failure.status === 409) {
        setTime('');
        setRefresh((current) => current + 1);
      }
      throw failure;
    }
    onDone(`Horário remarcado para ${formatRelativeDay(date).toLowerCase()} às ${formatTime(time)}.`);
  });

  return (
    <Modal
      title="Remarcar horário"
      onClose={onClose}
      footer={
        <Button full disabled={!time} pending={pending} onClick={submit}>
          {time ? `Remarcar para ${formatRelativeDay(date).toLowerCase()}, ${formatTime(time)}` : 'Escolha um horário'}
        </Button>
      }
    >
      <p>
        O horário atual é {formatTicketDay(appointment.date).toLowerCase()}, às{' '}
        {formatTime(appointment.time)}.
      </p>
      {error && <Notice tone="danger">{error}</Notice>}
      <AsyncView state={hours}>
        {(working) => (
          <>
            <DayPicker
              value={date}
              min={todayISO()}
              isClosed={(day) => !isWorkingDay(working, day)}
              onChange={(day) => {
                setDate(day);
                setTime('');
              }}
            />
            <DaySlots
              key={refresh}
              barberId={barberId}
              serviceIds={serviceIds.join(',')}
              date={date}
              hours={working}
              value={time}
              onSelect={setTime}
            />
          </>
        )}
      </AsyncView>
    </Modal>
  );
}
