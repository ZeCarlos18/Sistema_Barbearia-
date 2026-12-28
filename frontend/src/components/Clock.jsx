import { formatLongDay } from '../utils/dateUtils';
import styles from './Clock.module.css';

/** A data e a hora grandes que abrem Hoje e Resumo. */
export default function Clock({ day, time }) {
  return (
    <div className={styles.clock}>
      <p>{formatLongDay(day)}</p>
      <strong>{time}</strong>
    </div>
  );
}
