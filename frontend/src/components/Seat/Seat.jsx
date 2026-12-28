import { FiPlus } from 'react-icons/fi';
import { formatTime } from '../../utils/dateUtils';
import { firstName, formatPrice } from '../../utils/format';
import { endTime, visitState } from '../../utils/schedule';
import Button from '../ui/Button';
import styles from './Seat.module.css';

export const untilOf = ({ time, service_duration: duration }) =>
  `até\u00a0${formatTime(endTime(time, duration || 30))}`;

export const priceOf = (appointment) =>
  `${appointment.service_name}, ${formatPrice(appointment.price)}`;

function describeNext({ next, end }, short, who) {
  if (next?.kind !== 'visit' || (short && who)) return `até\u00a0${formatTime(end)}`;
  const name = next.appointment.user_name;
  return `até ${short ? firstName(name) : name}, às\u00a0${formatTime(next.time)}`;
}

/** Um atendimento numa linha só, para o celular. O toque abre os detalhes. */
export function VisitRow({ appointment, detail, showEnd = true, onOpen }) {
  const now = visitState(appointment) === 'now';
  return (
    <button type="button" className={now ? `${styles.row} ${styles.now}` : styles.row} onClick={onOpen}>
      <span>
        <strong>{appointment.user_name}</strong>
        <span>{detail}</span>
      </span>
      <span>
        <strong>{formatTime(appointment.time)}</strong>
        {showEnd && <span>{untilOf(appointment)}</span>}
      </span>
    </button>
  );
}

/** Horário vago com o atalho para encaixar alguém. `barber` só aparece para o chefe. */
export function FreeSeat({ gap, to, barber, wide }) {
  const who = barber && `com ${firstName(barber)}`;
  return (
    <div className={styles.free}>
      <h3>
        <span className={styles.line}>
          <span className={styles.hour}>{formatTime(gap.time)}</span>
          {wide && who && <small>{who}</small>}
        </span>{' '}
        {wide ? 'Livre' : 'livre'}
      </h3>
      <p>
        {!wide && who && `${who}, `}
        {describeNext(gap, !wide, who)}
      </p>
      <Button icon={FiPlus} to={to}>
        Encaixar<span className={wide ? undefined : 'visually-hidden'}> cliente</span>
        {who && <span className="visually-hidden"> {who}</span>}
      </Button>
    </div>
  );
}
