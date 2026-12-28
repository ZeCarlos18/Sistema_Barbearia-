import useCountdown from '../../hooks/useCountdown';
import useSubmit from '../../hooks/useSubmit';
import { acceptOffer, refuseOffer } from '../../services/waitlistService';
import { formatRelativeDay, formatTime } from '../../utils/dateUtils';
import { firstName } from '../../utils/format';
import Button from '../ui/Button';
import Notice from '../ui/Notice';
import Ticket, { TicketTime } from '../ui/Ticket';
import { useToast } from '../ui/toastContext';
import styles from './WaitlistOffer.module.css';

function Countdown({ expiresAt }) {
  const seconds = useCountdown(expiresAt);
  if (seconds === 0) return <p>O prazo para responder terminou.</p>;
  const label = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  return (
    <p className={styles.countdown}>
      Responda em <strong>{label}</strong>
    </p>
  );
}

/**
 * Aceitar ou recusar uma vaga da fila, sempre pelo id da própria oferta.
 * `stacked`: um botão por linha, como no bilhete vermelho.
 */
export function OfferActions({ entryId, onAnswered, stacked = false }) {
  const toast = useToast();
  const accept = useSubmit(async () => {
    await acceptOffer(entryId);
    toast('Horário confirmado. Ele já está em Meus horários.');
    onAnswered();
  });
  const refuse = useSubmit(async () => {
    await refuseOffer(entryId);
    toast('Vaga recusada.', 'info');
    onAnswered();
  });
  const error = accept.error || refuse.error;

  return (
    <>
      <div className={stacked ? `${styles.actions} ${styles.stacked}` : styles.actions}>
        <Button
          full={stacked}
          variant={stacked ? 'primary' : 'confirm'}
          pending={accept.pending}
          disabled={refuse.pending}
          onClick={accept.submit}
        >
          Confirmar horário
        </Button>
        <Button
          variant={stacked ? 'quiet' : 'secondary'}
          pending={refuse.pending}
          disabled={accept.pending}
          onClick={refuse.submit}
        >
          Recusar
        </Button>
      </div>
      {error && <Notice tone="danger">{error}</Notice>}
    </>
  );
}

export default function WaitlistOffer({ entry, onAnswered }) {
  return (
    <Ticket
      as="section"
      tone="now"
      stub={
        <>
          {entry.expires_at ? (
            <Countdown expiresAt={entry.expires_at} />
          ) : (
            <p>Responda logo: a oferta vale por alguns minutos.</p>
          )}
          <OfferActions stacked entryId={entry.id} onAnswered={onAnswered} />
        </>
      }
    >
      <h2>Abriu uma vaga para você</h2>
      <TicketTime>{formatTime(entry.time)}</TicketTime>
      <p>
        {formatRelativeDay(entry.date)}, {entry.service_name} com {firstName(entry.barber_name)}
      </p>
    </Ticket>
  );
}
