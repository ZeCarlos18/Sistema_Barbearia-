import { Link } from 'react-router-dom';
import { formatTime } from '../../utils/dateUtils';
import { firstName } from '../../utils/format';
import styles from './NextQueue.module.css';

/** A fila mais próxima. `barber` só aparece para o chefe, que vê as de todos. */
export default function NextQueue({ time, entries, barber, to }) {
  return (
    <section className={styles.queue}>
      <header>
        <h2>Fila das {formatTime(time)}</h2>
        {barber && <span>com {firstName(barber)}</span>}
      </header>
      <ol>
        {entries.slice(0, 3).map((entry) => (
          <li key={entry.id}>{entry.user_name}</li>
        ))}
      </ol>
      <Link to={to}>Organizar a fila</Link>
    </section>
  );
}
