import { FiCheck, FiPlus } from 'react-icons/fi';
import { FEATURES, isEnabled } from '../../config/features';
import { formatTime, isPast } from '../../utils/dateUtils';
import { describeDay, freeFrom, gapLength, toMinutes, visitState } from '../../utils/schedule';
import styles from './DaySheet.module.css';

const ROW_MINUTES = 300;

const NOTES = {
  done: (end) => `terminou\u00a0${end}`,
  now: (end) => `até\u00a0${end}`,
  next: (end) => `até\u00a0${end}`,
  late: () => 'falta concluir',
  missed: () => 'não compareceu',
};

function Visit({ time, end, appointment, onSelect }) {
  const state = visitState(appointment);
  return (
    <button
      type="button"
      className={`${styles.card} ${styles.visit} ${styles[state]}`}
      onClick={() => onSelect({ time, appointment })}
    >
      <strong className={styles.time}>{formatTime(time)}</strong>
      <span className={styles.text}>
        <strong>{appointment.user_name}</strong>
        <span>
          {state === 'done' && <FiCheck size={14} strokeWidth={3} aria-hidden="true" />}
          {appointment.service_name}, {NOTES[state](formatTime(end))}
        </span>
      </span>
    </button>
  );
}

function Block({ date, time, end, block, onSelect }) {
  const until = `até ${formatTime(end)}`;
  const label = (
    <>
      <strong className={styles.time}>{formatTime(time)}</strong>
      <span className={styles.note}>Bloqueado {until}</span>
    </>
  );
  if (!isEnabled(FEATURES.reopenSlot) || isPast(date, end)) {
    return <div className={`${styles.card} ${styles.block}`}>{label}</div>;
  }
  return (
    <button
      type="button"
      className={`${styles.card} ${styles.block}`}
      aria-label={`${formatTime(time)}, bloqueado ${until}. Reabrir`}
      onClick={() => onSelect({ time, block })}
    >
      {label}
      <u>Reabrir</u>
    </button>
  );
}

function Item({ item, items, date, onSelect }) {
  if (item.kind === 'visit') return <Visit {...item} onSelect={onSelect} />;
  if (item.kind === 'block') return <Block {...item} date={date} onSelect={onSelect} />;
  const time = formatTime(item.time);
  if (item.kind === 'past') {
    return (
      <div className={`${styles.card} ${styles.past}`}>
        <span className={styles.time}>{time}</span>
        <span className={styles.note}>Passou</span>
      </div>
    );
  }
  const length = gapLength(freeFrom(items, item.time));
  return (
    <button
      type="button"
      className={`${styles.card} ${styles.free}`}
      aria-label={`${time} livre por ${length}. Agendar ou bloquear`}
      onClick={() => onSelect({ time: item.time })}
    >
      <strong className={styles.time}>{time}</strong>
      <span className={styles.note}>
        <FiPlus size={18} strokeWidth={3} aria-hidden="true" />
        <span>
          Livre por <strong>{length}</strong>
        </span>
      </span>
    </button>
  );
}

function periodName(start) {
  if (start < 720) return 'Manhã';
  return start < 1080 ? 'Tarde' : 'Noite';
}

/** Parte o dia em fileiras de cinco horas, a partir do primeiro item. */
function splitRows(items) {
  const first = Math.floor(toMinutes(items[0].time) / 60) * 60;
  const rows = [];
  items.forEach((item) => {
    const index = Math.floor((toMinutes(item.time) - first) / ROW_MINUTES);
    rows[index] ??= { start: first + index * ROW_MINUTES, items: [] };
    rows[index].items.push(item);
  });
  return rows.filter(Boolean);
}

/** Posição e largura em quartos de hora, para o bilhete ter o tamanho do atendimento. */
function placement({ time, end }, start) {
  const from = (toMinutes(time) - start) / 15;
  const size = Math.max(2, Math.ceil((toMinutes(end) - toMinutes(time)) / 15));
  return { '--from': Math.floor(from) + 1, '--size': Math.min(size, 20 - Math.floor(from)) };
}

/** O dia do barbeiro: lista no celular, fileiras de bilhetes no computador. */
export default function DaySheet({ items, date, appointments, onSelect }) {
  return (
    <div className={styles.sheet}>
      {splitRows(items).map(({ start, items: row }) => (
        <section key={start}>
          <h2>{periodName(start)}</h2>
          <ol className={styles.row}>
            {row.map((item) => (
              <li
                key={item.appointment?.id ?? item.time}
                className={item.kind === 'past' ? styles.gone : undefined}
                style={placement(item, start)}
              >
                <Item item={item} items={items} date={date} onSelect={onSelect} />
              </li>
            ))}
          </ol>
        </section>
      ))}
      <footer className={styles.footer}>
        <ul className={styles.legend} aria-hidden="true">
          <li className={styles.done}>Atendido</li>
          <li className={styles.now}>Agora</li>
          <li className={styles.next}>Marcado</li>
          <li className={styles.free}>Livre</li>
          <li className={styles.block}>Bloqueado</li>
        </ul>
        <strong>{describeDay(appointments) || 'Nenhum cliente marcado'}</strong>
      </footer>
    </div>
  );
}
