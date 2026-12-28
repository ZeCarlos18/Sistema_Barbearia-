import { useCallback, useState } from 'react';
import QueueTicket from '../../components/QueueTicket/QueueTicket';
import Button from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/Modal';
import { useToast } from '../../components/ui/toastContext';
import useAsync from '../../hooks/useAsync';
import { getQueuePosition, leaveWaitlist } from '../../services/waitlistService';
import { formatRelativeDay, formatTime, isPast } from '../../utils/dateUtils';
import { firstName } from '../../utils/format';
import styles from './Client.module.css';

const describe = (entry) => `${formatRelativeDay(entry.date)} às ${formatTime(entry.time)}`;
const isWaiting = (entry) => entry.status === 'waiting' && !isPast(entry.date, entry.time);

/** Filas em que o cliente está esperando. Some quando não há nenhuma. */
export default function WaitlistEntries({ entries, onChange }) {
  const waiting = entries.filter(isWaiting);
  if (waiting.length === 0) return null;
  return <Queue waiting={waiting} onChange={onChange} />;
}

function Queue({ waiting, onChange }) {
  const toast = useToast();
  const [leaving, setLeaving] = useState(null);
  const ids = waiting.map(({ id }) => id).join();

  // A posição é um complemento: se ela não vier, a fila aparece do mesmo jeito.
  const load = useCallback(async () => {
    const list = ids.split(',');
    const answers = await Promise.allSettled(list.map(getQueuePosition));
    return Object.fromEntries(list.map((id, index) => [id, answers[index].value]));
  }, [ids]);
  const positions = useAsync(load).data || {};
  const isFirst = waiting.length === 1 && positions[ids] === 1;

  return (
    <section>
      <h2>{isFirst ? 'Você é o primeiro da fila' : 'Lista de espera'}</h2>
      <ul className={styles.stack}>
        {waiting.map((entry) => (
          <li key={entry.id}>
            <QueueTicket
              position={positions[entry.id]}
              title={describe(entry)}
              action={
                <Button variant="link" aria-label="Sair da fila" onClick={() => setLeaving(entry)}>
                  Sair
                </Button>
              }
            >
              {entry.service_name} com {firstName(entry.barber_name)}
            </QueueTicket>
          </li>
        ))}
      </ul>
      {leaving && (
        <ConfirmDialog
          title="Sair da fila?"
          confirmLabel="Sair da fila"
          onClose={() => setLeaving(null)}
          onConfirm={async () => {
            await leaveWaitlist(leaving.id);
            setLeaving(null);
            toast('Você saiu da fila.', 'info');
            onChange();
          }}
        >
          <p>Você perde o lugar em {describe(leaving).toLowerCase()}. Para voltar, entra no fim da fila.</p>
        </ConfirmDialog>
      )}
    </section>
  );
}
