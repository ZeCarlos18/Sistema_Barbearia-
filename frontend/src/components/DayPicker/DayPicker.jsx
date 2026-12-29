import { useState } from 'react';
import { FiChevronLeft, FiChevronRight } from 'react-icons/fi';
import {
  addDays,
  addMonths,
  formatLongDay,
  formatMonth,
  formatWeekday,
  monthDays,
  parseDay,
  todayISO,
  weekDays,
} from '../../utils/dateUtils';
import useWide from '../../hooks/useWide';
import IconButton from '../ui/IconButton';
import styles from './DayPicker.module.css';

/**
 * Calendário único do sistema: abre na semana e expande para o mês.
 * `wideMonth` já abre no mês, e fica nele, nas telas largas.
 * `min` desativa os dias anteriores; `isClosed(dia)` desativa os sem expediente.
 */
export default function DayPicker({
  value,
  onChange,
  min,
  isClosed = () => false,
  wideMonth = false,
}) {
  const alwaysMonth = useWide() && wideMonth;
  const [opened, setOpened] = useState(false);
  const expanded = alwaysMonth || opened;
  const [cursor, setCursor] = useState(value);
  const [lastValue, setLastValue] = useState(value);

  // O dia mudou por fora (botão "Hoje", link): o calendário acompanha.
  if (value !== lastValue) {
    setLastValue(value);
    setCursor(value);
  }

  const days = expanded ? monthDays(cursor) : weekDays(cursor);
  const move = (step) => setCursor(expanded ? addMonths(cursor, step) : addDays(cursor, step * 7));
  const [month, year] = formatMonth(expanded ? cursor : days[3]).split(' de ');
  const period = expanded ? 'mês' : 'semana';
  const previousDisabled = Boolean(min) && addDays(days[0], -1) < min;

  return (
    <div className={styles.picker}>
      <div className={styles.header}>
        <strong aria-live="polite">
          {month}
          <span className={styles.year}> de {year}</span>
        </strong>
        {!alwaysMonth && (
          <button type="button" className={styles.toggle} onClick={() => setOpened(!opened)}>
            {opened ? 'Ver semana' : 'Ver mês'}
          </button>
        )}
        <IconButton
          icon={FiChevronLeft}
          label={`Voltar um${expanded ? '' : 'a'} ${period}`}
          disabled={previousDisabled}
          onClick={() => move(-1)}
        />
        <IconButton
          icon={FiChevronRight}
          label={`Avançar um${expanded ? '' : 'a'} ${period}`}
          onClick={() => move(1)}
        />
      </div>

      <div className={expanded ? styles.grid : `${styles.grid} ${styles.week}`}>
        {expanded &&
          days.slice(0, 7).map((day) => (
            <span key={day} className={styles.weekday} aria-hidden="true">
              {formatWeekday(day)}
            </span>
          ))}
        {days.map((day) => {
          const closed = isClosed(day);
          const outside = expanded && day.slice(0, 7) !== cursor.slice(0, 7);
          const classes = [styles.day, outside && styles.outside, day === todayISO() && styles.today];
          return (
            <button
              key={day}
              type="button"
              className={classes.filter(Boolean).join(' ')}
              aria-label={formatLongDay(day) + (closed ? ', sem atendimento' : '')}
              aria-pressed={day === value}
              disabled={closed || Boolean(min && day < min)}
              onClick={() => onChange(day)}
            >
              {!expanded && <span className={styles.weekday}>{formatWeekday(day)}</span>}
              {parseDay(day).getDate()}
            </button>
          );
        })}
      </div>
    </div>
  );
}
