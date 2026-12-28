import { useEffect, useRef } from 'react';
import { FiCheck } from 'react-icons/fi';
import { Link } from 'react-router-dom';
import { formatTime } from '../../utils/dateUtils';
import { visitState } from '../../utils/schedule';
import styles from './Roll.module.css';

const NOTES = { late: 'Falta concluir', missed: 'Não compareceu' };

function Visit({ appointment, time, note, onOpen }) {
  const state = visitState(appointment);
  return (
    <button
      type="button"
      className={`${styles.ticket} ${styles[state]}`}
      onClick={() => onOpen(appointment)}
    >
      {time}
      <span>
        <strong>{appointment.user_name}</strong>
        <span>
          {state === 'done' && <FiCheck size={14} strokeWidth={3} aria-hidden="true" />}
          {note(appointment, NOTES[state])}
        </span>
      </span>
    </button>
  );
}

/**
 * O dia numa tira de bilhetes, como o rolo da máquina de senhas. Abre já no que é agora.
 * `note(agendamento, aviso)` escreve a linha de baixo; `bookingAt(item)`, o destino do vago.
 */
export default function Roll({ items, bookingAt, onOpen, note, bleed = false }) {
  const ref = useRef(null);

  useEffect(() => {
    const roll = ref.current;
    const current = roll.querySelector('[data-open]');
    if (current) roll.scrollLeft = current.offsetLeft - roll.offsetLeft - current.offsetWidth * 2;
  }, []);

  return (
    <ol ref={ref} className={bleed ? `${styles.roll} ${styles.bleed}` : styles.roll}>
      {items.map((item) => {
        const time = <strong className={styles.time}>{formatTime(item.time)}</strong>;
        if (item.kind === 'free') {
          return (
            <li key={item.time} className={styles.gap}>
              <Link className={styles.free} to={bookingAt(item)}>
                {time}
                <span>
                  <strong>Livre até{'\u00a0'}{formatTime(item.end)}</strong>
                  <span>Encaixar cliente</span>
                </span>
              </Link>
            </li>
          );
        }
        if (item.kind === 'block') {
          return (
            <li key={item.time} className={styles.block}>
              {time}
              <span>Bloqueado até{'\u00a0'}{formatTime(item.end)}</span>
            </li>
          );
        }
        const { appointment } = item;
        const open = ['now', 'next'].includes(visitState(appointment));
        return (
          <li key={appointment.id} data-open={open || undefined}>
            <Visit appointment={appointment} time={time} note={note} onOpen={onOpen} />
          </li>
        );
      })}
    </ol>
  );
}
