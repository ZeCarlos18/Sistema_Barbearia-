import { useState } from 'react';
import { SelectField } from '../../components/ui/Field';
import { ConfirmDialog } from '../../components/ui/Modal';
import { createBlock } from '../../services/availabilityService';
import { formatLongDay } from '../../utils/dateUtils';
import { plural } from '../../utils/format';

/** Os três efeitos que a API oferece para os agendamentos do dia. */
const ACTIONS = [
  { value: 'suggest_reschedule', label: 'Manter e pedir que o cliente remarque' },
  { value: 'maintenance_warning', label: 'Manter e avisar que o barbeiro vai entrar em contato' },
  { value: 'auto_cancel', label: 'Cancelar e avisar o cliente' },
];

/** `barbers`: { id, name, appointments } de quem pode ter o dia bloqueado. Com mais de um, pergunta. */
export default function BlockDayDialog({ barbers, date, onDone, onClose }) {
  const [barberId, setBarberId] = useState(barbers[0].id);
  const [action, setAction] = useState(ACTIONS[0].value);
  const { appointments } = barbers.find(({ id }) => id === barberId);

  return (
    <ConfirmDialog
      title="Bloquear o dia?"
      confirmLabel="Bloquear o dia"
      onClose={onClose}
      onConfirm={async () => {
        await createBlock({
          barberId,
          startDate: date,
          endDate: date,
          startTime: null,
          endTime: null,
          reason: 'Dia bloqueado',
          action,
        });
        onDone();
      }}
    >
      <p>{formatLongDay(date)} deixa de receber agendamentos.</p>
      {barbers.length > 1 && (
        <SelectField
          label="Barbeiro"
          value={barberId}
          onChange={(event) => setBarberId(Number(event.target.value))}
        >
          {barbers.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </SelectField>
      )}
      {appointments.length > 0 && (
        <SelectField
          label={`O que fazer com ${plural(appointments.length, 'cliente já marcado', 'clientes já marcados')}`}
          value={action}
          onChange={(event) => setAction(event.target.value)}
        >
          {ACTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </SelectField>
      )}
    </ConfirmDialog>
  );
}
