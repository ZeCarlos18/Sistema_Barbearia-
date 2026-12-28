import { useState } from 'react';
import { FiCheck, FiRepeat, FiUserX, FiX } from 'react-icons/fi';
import { FEATURES, isEnabled } from '../../config/features';
import useSubmit from '../../hooks/useSubmit';
import { updateAppointmentStatus } from '../../services/appointmentService';
import { formatRelativeDay, isPast, toTime } from '../../utils/dateUtils';
import RescheduleDialog from '../RescheduleDialog/RescheduleDialog';
import Button from '../ui/Button';
import { ConfirmDialog } from '../ui/Modal';
import Notice from '../ui/Notice';
import { useToast } from '../ui/toastContext';
import styles from './AppointmentActions.module.css';

/**
 * O que o barbeiro pode fazer com um horário aberto. Antes da hora: remarcar e cancelar.
 * Depois que começou: concluir ou marcar falta.
 */
export default function AppointmentActions({ appointment, onChange, compact = false }) {
  const toast = useToast();
  const [dialog, setDialog] = useState(null);
  const started = isPast(appointment.date, appointment.time);

  function finish(message) {
    setDialog(null);
    toast(message);
    onChange();
  }

  const complete = useSubmit(async () => {
    await updateAppointmentStatus(appointment.id, 'completed');
    finish(`Atendimento de ${appointment.user_name} concluído.`);
  });
  const miss = useSubmit(async () => {
    await updateAppointmentStatus(appointment.id, 'no_show');
    finish(`Falta de ${appointment.user_name} registrada.`);
  });
  const error = complete.error || miss.error;

  return (
    <div className={styles.wrap}>
      <div className={styles.actions}>
        {started ? (
          <>
            <Button
              variant={compact ? 'secondary' : 'primary'}
              icon={FiCheck}
              pending={complete.pending}
              onClick={complete.submit}
            >
              Concluir
            </Button>
            {isEnabled(FEATURES.noShow) && (
              <Button variant="secondary" icon={FiUserX} pending={miss.pending} onClick={miss.submit}>
                Não compareceu
              </Button>
            )}
          </>
        ) : (
          isEnabled(FEATURES.reschedule) && (
            <Button variant="secondary" icon={FiRepeat} onClick={() => setDialog('reschedule')}>
              Remarcar
            </Button>
          )
        )}
        <Button variant={compact ? 'quiet' : 'secondary'} icon={FiX} onClick={() => setDialog('cancel')}>
          Cancelar horário
        </Button>
      </div>
      {error && <Notice tone="danger">{error}</Notice>}

      {dialog === 'cancel' && (
        <ConfirmDialog
          title="Cancelar este horário?"
          confirmLabel="Cancelar horário"
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            await updateAppointmentStatus(appointment.id, 'cancelled');
            finish('Horário cancelado.');
          }}
        >
          <p>
            {appointment.user_name}, {formatRelativeDay(appointment.date).toLowerCase()} às{' '}
            {toTime(appointment.time)}. Avise o cliente: para ele, o horário passa a aparecer como
            cancelado.
          </p>
        </ConfirmDialog>
      )}
      {dialog === 'reschedule' && (
        <RescheduleDialog appointment={appointment} onDone={finish} onClose={() => setDialog(null)} />
      )}
    </div>
  );
}
