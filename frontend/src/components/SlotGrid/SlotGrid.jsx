import { formatTime } from '../../utils/dateUtils';
import styles from './SlotGrid.module.css';

/**
 * Horários do dia: papel cheio é livre, tracejado é ocupado.
 * Sem `onWaitlist`, os ocupados ficam só como informação.
 */
export default function SlotGrid({ slots, value, onSelect, onWaitlist }) {
  return (
    <div className={styles.frame}>
      <ol className={styles.grid}>
        {slots.map(({ time, status }) => {
          const waitlist = status === 'occupied' && Boolean(onWaitlist);
          const free = status === 'available';
          return (
            <li key={time}>
              <button
                type="button"
                className={free ? styles.slot : `${styles.slot} ${styles.taken}`}
                aria-pressed={free ? time === value : undefined}
                aria-label={waitlist ? `${formatTime(time)}, entrar na fila` : undefined}
                disabled={!free && !waitlist}
                onClick={() => (free ? onSelect(time) : onWaitlist(time))}
              >
                {formatTime(time)}
                {waitlist && (
                  <small>
                    <span>Entrar na </span>fila
                  </small>
                )}
                {!free && !waitlist && <span className="visually-hidden">, indisponível</span>}
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
