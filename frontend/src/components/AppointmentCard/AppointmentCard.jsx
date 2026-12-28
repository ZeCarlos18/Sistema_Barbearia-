import { useState } from 'react';
import { FEATURES, isEnabled } from '../../config/features';
import { cancelAppointment } from '../../services/appointmentService';
import { formatTicketDay, formatTime, hoursUntil, toTime } from '../../utils/dateUtils';
import { formatDuration, formatPrice } from '../../utils/format';
import RescheduleDialog from '../RescheduleDialog/RescheduleDialog';
import Button from '../ui/Button';
import DetailList from '../ui/DetailList';
import { ConfirmDialog } from '../ui/Modal';
import StatusBadge from '../ui/StatusBadge';
import Ticket, { TicketTime } from '../ui/Ticket';
import { useToast } from '../ui/toastContext';
import styles from './AppointmentCard.module.css';

const CANCEL_LIMIT_HOURS = 24;

/** Horário futuro do cliente, com as ações que a regra de 24 h permite. */
export default function AppointmentCard({ appointment, featured = false, onChange }) {
  const toast = useToast();
  const [dialog, setDialog] = useState(null);
  const time = toTime(appointment.time);
  const canChange = hoursUntil(appointment.date, time) >= CANCEL_LIMIT_HOURS;

  function finish(message) {
    setDialog(null);
    toast(message);
    onChange();
  }

  return (
    <>
      <Ticket
        side={featured}
        stub={
          <div className={featured ? `${styles.stub} ${styles.featured}` : styles.stub}>
            <div className={styles.what}>
              <div>
                <h3>{appointment.service_name}</h3>
                <p>
                  com {appointment.barber_name}, {formatDuration(appointment.duration)}
                </p>
              </div>
              <strong className={styles.price}>{formatPrice(appointment.price)}</strong>
            </div>
            {canChange ? (
              <div className={styles.actions}>
                {isEnabled(FEATURES.reschedule) && (
                  <Button variant="secondary" onClick={() => setDialog('reschedule')}>
                    Remarcar
                  </Button>
                )}
                <Button variant="secondary" onClick={() => setDialog('cancel')}>
                  Cancelar horário
                </Button>
              </div>
            ) : (
              <p className={styles.rule}>
                Faltam menos de 24 h. Para mudar ou cancelar, fale com a barbearia.
              </p>
            )}
          </div>
        }
      >
        <div className={styles.top}>
          <strong>{formatTicketDay(appointment.date)}</strong>
          <StatusBadge status={appointment.status} />
        </div>
        <TicketTime max={featured ? 250 : 136}>{formatTime(time)}</TicketTime>
      </Ticket>

      {dialog === 'cancel' && (
        <ConfirmDialog
          title="Cancelar este horário?"
          confirmLabel="Cancelar horário"
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            await cancelAppointment(appointment.id);
            finish('Horário cancelado.');
          }}
        >
          <DetailList
            items={[
              ['Quando', `${formatTicketDay(appointment.date)}, às ${formatTime(time)}`],
              ['Serviço', appointment.service_name],
              ['Barbeiro', appointment.barber_name],
            ]}
          />
        </ConfirmDialog>
      )}
      {dialog === 'reschedule' && (
        <RescheduleDialog appointment={appointment} onDone={finish} onClose={() => setDialog(null)} />
      )}
    </>
  );
}
