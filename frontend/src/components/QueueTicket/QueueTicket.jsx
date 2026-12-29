import { FiClock } from 'react-icons/fi';
import styles from './QueueTicket.module.css';

/** O lugar da pessoa na fila. Sem a posição, mostra um relógio em vez de inventar um número. */
export default function QueueTicket({ position, title, children, action, large = false }) {
  return (
    <div className={large ? `${styles.ticket} ${styles.large}` : styles.ticket}>
      <span className={styles.position}>
        {position ? (
          <>
            <span className="visually-hidden">Posição </span>
            {position}
          </>
        ) : (
          <FiClock size={32} aria-hidden="true" />
        )}
      </span>
      <div className={styles.text}>
        <h3>{title}</h3>
        <p>{children}</p>
      </div>
      {action}
    </div>
  );
}
