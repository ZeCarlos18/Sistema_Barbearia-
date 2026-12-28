import StatusBadge from '../../components/ui/StatusBadge';
import { FEATURES, isEnabled } from '../../config/features';
import { parseMoment, toDay, toTime } from '../../utils/dateUtils';
import styles from './Timeline.module.css';

function endTime({ date, time, service_duration: duration }) {
  const end = parseMoment(toDay(date), time);
  end.setMinutes(end.getMinutes() + duration);
  return `${String(end.getHours()).padStart(2, '0')}:${String(end.getMinutes()).padStart(2, '0')}`;
}

function Row({ row, onSelect }) {
  const { time, appointments, block, past } = row;

  if (appointments.length > 0) {
    return appointments.map((appointment) => (
      <button
        key={appointment.id}
        type="button"
        className={styles.booked}
        onClick={() => onSelect({ time, appointment })}
      >
        <span>
          <strong>{appointment.user_name}</strong>
          <span>
            {appointment.service_name}
            {appointment.service_duration && `, até ${endTime({ ...appointment, time: toTime(time) })}`}
          </span>
        </span>
        <StatusBadge status={appointment.status} />
      </button>
    ));
  }

  if (block) {
    if (!isEnabled(FEATURES.reopenSlot) || past) return <span className={styles.blocked}>Bloqueado</span>;
    return (
      <button
        type="button"
        className={`${styles.blocked} ${styles.action}`}
        aria-label={`${time}, bloqueado. Reabrir`}
        onClick={() => onSelect({ time, block })}
      >
        Bloqueado <u>Reabrir</u>
      </button>
    );
  }

  if (past) return <span className={styles.past}>Passou</span>;

  return (
    <button
      type="button"
      className={styles.free}
      aria-label={`${time}, livre. Agendar ou bloquear`}
      onClick={() => onSelect({ time })}
    >
      Livre
    </button>
  );
}

/** Régua do dia: dente longo na hora cheia, curto na meia hora. */
export default function Timeline({ rows, onSelect }) {
  return (
    <ol className={styles.timeline}>
      {rows.map((row) => (
        <li key={row.time} className={row.time.endsWith(':00') ? styles.hour : undefined}>
          <span className={styles.time}>{row.time}</span>
          <div className={styles.cell}>
            <Row row={row} onSelect={onSelect} />
          </div>
        </li>
      ))}
    </ol>
  );
}
