import { formatTime } from '../../utils/dateUtils';
import { formatDuration } from '../../utils/format';
import styles from './SlotGrid.module.css';

/** O que o leitor de tela diz quando só a hora não basta. */
function labelOf({ time, freeMinutes }, { short, waitlist }) {
  if (short) return `${formatTime(time)}, só ${formatDuration(freeMinutes)}, não dá tempo`;
  return waitlist ? `${formatTime(time)} entrar na fila` : undefined;
}

/**
 * Horários do dia: papel cheio é livre, tracejado é ocupado.
 * Com `freeMinutes`, o barbeiro está livre, mas não dá tempo de fazer tudo.
 * Sem `onWaitlist`, os ocupados ficam só como informação.
 */
export default function SlotGrid({ slots, value, onSelect, onWaitlist, onShort }) {
  return (
    <div className={styles.frame}>
      <ol className={styles.grid}>
        {slots.map((slot) => {
          const { time, status, freeMinutes } = slot;
          const short = Boolean(freeMinutes && onShort);
          const waitlist = !short && status === 'occupied' && Boolean(onWaitlist);
          const free = status === 'available';
          return (
            <li key={time}>
              <button
                type="button"
                className={free ? styles.slot : `${styles.slot} ${styles.taken}`}
                aria-pressed={free ? time === value : undefined}
                aria-label={labelOf(slot, { short, waitlist })}
                disabled={!free && !waitlist && !short}
                onClick={() => {
                  if (free) onSelect(time);
                  else if (short) onShort(slot);
                  else onWaitlist(time);
                }}
              >
                {formatTime(time)}
                {short && <small>só {formatDuration(freeMinutes)}</small>}
                {waitlist && (
                  <small>
                    <span>Entrar na </span>fila
                  </small>
                )}
                {!free && !waitlist && !short && <span className="visually-hidden">, indisponível</span>}
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
