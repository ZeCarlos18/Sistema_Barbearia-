import { useState } from 'react';
import { FiCheck, FiPhone } from 'react-icons/fi';
import { FEATURES, isEnabled } from '../../config/features';
import useSubmit from '../../hooks/useSubmit';
import { updateAppointmentStatus } from '../../services/appointmentService';
import { formatTicketDay, formatTime, isPast } from '../../utils/dateUtils';
import RescheduleDialog from '../RescheduleDialog/RescheduleDialog';
import Button from '../ui/Button';
import DetailList from '../ui/DetailList';
import { ConfirmDialog } from '../ui/Modal';
import Notice from '../ui/Notice';
import { useToast } from '../ui/toastContext';
import styles from './AppointmentActions.module.css';

/** Conclui o atendimento sem passar por outra janela. Aceita as opções de aparência do botão. */
export function CompleteButton({ appointment, onDone, children = 'Concluir', ...look }) {
  const toast = useToast();
  const { submit, pending, error } = useSubmit(async () => {
    await updateAppointmentStatus(appointment.id, 'completed');
    toast(`Atendimento de ${appointment.user_name} concluído.`);
    onDone();
  });

  return (
    <>
      <Button icon={FiCheck} pending={pending} onClick={submit} {...look}>
        {children}
      </Button>
      {error && <Notice tone="danger">{error}</Notice>}
    </>
  );
}

/**
 * O que o barbeiro pode fazer com um horário aberto. Antes da hora: remarcar e cancelar.
 * Depois que começou: concluir ou marcar falta.
 */
export default function AppointmentActions({ appointment, onChange }) {
  const toast = useToast();
  const [dialog, setDialog] = useState(null);
  const started = isPast(appointment.date, appointment.time);

  function finish(message) {
    setDialog(null);
    toast(message);
    onChange();
  }

  const miss = useSubmit(async () => {
    await updateAppointmentStatus(appointment.id, 'no_show');
    finish(`Falta de ${appointment.user_name} registrada.`);
  });

  return (
    <div className={styles.wrap}>
      {started && <CompleteButton full appointment={appointment} onDone={onChange} />}
      <div className={styles.actions}>
        {appointment.user_phone && (
          <Button variant="secondary" icon={FiPhone} href={`tel:${appointment.user_phone}`}>
            Ligar
          </Button>
        )}
        {!started && isEnabled(FEATURES.reschedule) && (
          <Button variant="secondary" onClick={() => setDialog('reschedule')}>
            Remarcar
          </Button>
        )}
        {started && isEnabled(FEATURES.noShow) && (
          <Button variant="secondary" pending={miss.pending} onClick={miss.submit}>
            Não compareceu
          </Button>
        )}
        <Button variant="secondary" onClick={() => setDialog('cancel')}>
          Cancelar horário
        </Button>
      </div>
      {miss.error && <Notice tone="danger">{miss.error}</Notice>}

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
          <DetailList
            items={[
              ['Cliente', appointment.user_name],
              ['Quando', `${formatTicketDay(appointment.date)}, às ${formatTime(appointment.time)}`],
              ['Serviço', appointment.service_name],
            ]}
          />
          <p>Avise o cliente: para ele, o horário passa a aparecer como cancelado.</p>
        </ConfirmDialog>
      )}
      {dialog === 'reschedule' && (
        <RescheduleDialog appointment={appointment} onDone={finish} onClose={() => setDialog(null)} />
      )}
    </div>
  );
}
