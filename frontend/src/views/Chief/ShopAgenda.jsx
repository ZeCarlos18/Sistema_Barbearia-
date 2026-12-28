import { useCallback, useState } from 'react';
import { FiPlus } from 'react-icons/fi';
import { Link, useSearchParams } from 'react-router-dom';
import DayPicker from '../../components/DayPicker/DayPicker';
import PageHeader from '../../components/PageHeader';
import QueueTicket from '../../components/QueueTicket/QueueTicket';
import Button from '../../components/ui/Button';
import { AsyncView, EmptyState } from '../../components/ui/States';
import { useToast } from '../../components/ui/toastContext';
import { FEATURES, isEnabled } from '../../config/features';
import useAsync from '../../hooks/useAsync';
import useNow from '../../hooks/useNow';
import { getShopDay } from '../../services/shopService';
import { getNextQueue } from '../../services/waitlistService';
import { formatDayTitle, formatTime, isPast, todayISO } from '../../utils/dateUtils';
import { firstName } from '../../utils/format';
import {
  buildDay,
  describeDay,
  firstGap,
  freeFrom,
  gapLength,
  isOpen,
  isWorkingDay,
  toMinutes,
  visitState,
} from '../../utils/schedule';
import BlockDayDialog from '../Barber/BlockDayDialog';
import SelectedDialog from '../Barber/SelectedDialog';
import styles from './ShopAgenda.module.css';

const HALF = 30;
const NOTES = { done: 'atendido', now: 'agora', next: 'marcado', late: 'falta concluir', missed: 'não compareceu' };

async function loadDay(date) {
  const barbers = await getShopDay(date);
  // A fila é um complemento: sem resposta dela, a agenda aparece do mesmo jeito.
  const queue = await getNextQueue(barbers, date).catch(() => null);
  return {
    queue,
    lanes: barbers.map((barber) => ({ barber, items: buildDay({ date, ...barber }) })),
  };
}

/** Da primeira à última hora com algum barbeiro, com meia hora de folga para o último rótulo. */
function readRange(lanes) {
  const items = lanes.flatMap((lane) => lane.items);
  const from = Math.floor(Math.min(...items.map(({ time }) => toMinutes(time))) / 60) * 60;
  const until = Math.ceil(Math.max(...items.map(({ end }) => toMinutes(end))) / 60) * 60;
  return { from, until, length: until - from + HALF };
}

const place = ({ from, length }, start, minutes) => ({
  '--from': (start - from) / length,
  '--size': Math.max(minutes, HALF) / length,
});

function Hours({ range, now }) {
  const hours = [];
  for (let minute = range.from; minute <= range.until; minute += 60) hours.push(minute);
  const current = now && toMinutes(now) >= range.from && toMinutes(now) <= range.until;

  return (
    <div className={`${styles.track} ${styles.hours}`} aria-hidden="true">
      {hours
        .filter((minute) => !current || Math.abs(minute - toMinutes(now)) >= HALF)
        .map((minute) => (
          <span key={minute} style={place(range, minute, HALF)}>
            {minute / 60}h
          </span>
        ))}
      {current && (
        <strong className={styles.clock} style={place(range, toMinutes(now), HALF)}>
          {now}
        </strong>
      )}
    </div>
  );
}

function Item({ item, items, barber, date, gap, onSelect }) {
  const { kind, time, appointment, block } = item;
  if (kind === 'visit') {
    const state = visitState(appointment);
    return (
      <button
        type="button"
        className={`${styles.ticket} ${styles[state]}`}
        onClick={() => onSelect({ barber, appointment })}
      >
        <strong>{formatTime(time)}</strong>
        <span>
          {appointment.user_name}
          {state === 'late' && <small>Falta concluir</small>}
          <span className="visually-hidden">
            , {appointment.service_name}, até {formatTime(item.end)}, {NOTES[state]}
          </span>
        </span>
      </button>
    );
  }
  if (kind === 'block') {
    if (!isEnabled(FEATURES.reopenSlot) || isPast(date, item.end)) {
      return <div className={styles.block}>Bloqueado</div>;
    }
    return (
      <button
        type="button"
        className={styles.block}
        aria-label={`Bloqueado das ${formatTime(time)} às ${formatTime(item.end)}, ${barber.name}. Reabrir`}
        onClick={() => onSelect({ barber, block })}
      >
        Bloqueado
      </button>
    );
  }
  if (time === gap?.time) {
    return (
      <Link className={styles.gap} to={`/bookings/new?barber=${barber.id}&date=${date}&time=${time}`}>
        <FiPlus size={20} strokeWidth={2.5} aria-hidden="true" />
        Encaixar
        <span className="visually-hidden">
          {' '}
          cliente às {formatTime(time)} com {barber.name}, livre por {gapLength(gap)}
        </span>
      </Link>
    );
  }
  return (
    <button
      type="button"
      className={styles.free}
      aria-label={`${formatTime(time)}, livre por ${gapLength(freeFrom(items, time))}, ${barber.name}. Agendar ou bloquear`}
      onClick={() => onSelect({ barber, time })}
    >
      <FiPlus size={18} strokeWidth={2.5} aria-hidden="true" />
    </button>
  );
}

function Lane({ lane, range, date, onSelect }) {
  const { barber, items } = lane;
  const busy = items.some(({ kind, appointment }) => kind === 'visit' && visitState(appointment) === 'now');
  const gap = date === todayISO() && !busy ? firstGap(items) : null;
  const works = isWorkingDay(barber.hours, date);

  return (
    <li className={styles.lane}>
      <div className={styles.name}>
        <h2>
          <Link to={`/agenda?barber=${barber.id}&date=${date}`}>{barber.name}</Link>
        </h2>
        <p>{describeDay(barber.appointments) || (works ? 'Nenhum cliente' : 'Não atende neste dia')}</p>
      </div>
      <ol className={styles.track}>
        {items
          .filter(({ kind }) => kind !== 'past')
          .map((item) => (
            <li
              key={item.appointment?.id ?? item.time}
              style={place(range, toMinutes(item.time), toMinutes(item.end) - toMinutes(item.time))}
            >
              <Item item={item} items={items} barber={barber} date={date} gap={gap} onSelect={onSelect} />
            </li>
          ))}
      </ol>
    </li>
  );
}

function Queue({ queue, date }) {
  const { barber, time, entries } = queue;
  return (
    <section className={styles.queue}>
      <div className={styles.name}>
        <h2>Fila de espera</h2>
        <p>
          {entries.length === 1 ? 'Quer' : 'Querem'} as {formatTime(time)}, {firstName(barber.name)}
        </p>
      </div>
      <ol>
        {entries.slice(0, 3).map((entry, index) => (
          <li key={entry.id}>
            <QueueTicket position={index + 1} title={entry.user_name}>
              {entry.service_name}
            </QueueTicket>
          </li>
        ))}
      </ol>
      <Button variant="secondary" to={`/waitlist?barber=${barber.id}&date=${date}`}>
        Trocar a ordem
      </Button>
    </section>
  );
}

/** A agenda do chefe no computador: uma faixa por barbeiro, na mesma régua de horas. */
export default function ShopAgenda() {
  const toast = useToast();
  const now = useNow();
  const [params, setParams] = useSearchParams();
  const [selected, setSelected] = useState(null);
  const [blockingDay, setBlockingDay] = useState(false);
  const date = params.get('date') || todayISO();
  const load = useCallback(() => loadDay(date), [date]);
  const state = useAsync(load);

  const goTo = (day) => setParams(day === todayISO() ? {} : { date: day }, { replace: true });
  const lanes = state.data?.lanes ?? [];
  const blockable = lanes
    .filter(({ items }) => items.some(({ kind, end }) => kind !== 'block' && !isPast(date, end)))
    .map(({ barber }) => ({ ...barber, appointments: barber.appointments.filter(isOpen) }));

  function finish(message) {
    setSelected(null);
    setBlockingDay(false);
    if (message) toast(message);
    state.reload();
  }

  return (
    <div className={styles.agenda}>
      <div className={styles.header}>
        <PageHeader title={formatDayTitle(date)} />
        <DayPicker value={date} onChange={goTo} />
        <div className={styles.actions}>
          {date !== todayISO() && (
            <Button variant="link" onClick={() => goTo(todayISO())}>
              Voltar para hoje
            </Button>
          )}
          {blockable.length > 0 && (
            <Button variant="secondary" onClick={() => setBlockingDay(true)}>
              Bloquear o dia
            </Button>
          )}
        </div>
      </div>

      <AsyncView state={state} rows={6}>
        {({ queue }) => {
          if (lanes.every(({ items }) => items.length === 0)) {
            return <EmptyState title="Sem expediente neste dia">Escolha outro dia no calendário.</EmptyState>;
          }
          const range = readRange(lanes);
          return (
            <>
              <div className={styles.scroll}>
                <div className={styles.board} style={{ '--halves': range.length / HALF }}>
                  <Hours range={range} now={date === now.day ? now.time : null} />
                  <ul>
                    {lanes.map((lane) => (
                      <Lane
                        key={lane.barber.id}
                        lane={lane}
                        range={range}
                        date={date}
                        onSelect={setSelected}
                      />
                    ))}
                  </ul>
                </div>
              </div>
              {queue && <Queue queue={queue} date={date} />}
            </>
          );
        }}
      </AsyncView>

      {blockingDay && (
        <BlockDayDialog
          barbers={blockable}
          date={date}
          onDone={() => finish('Dia bloqueado.')}
          onClose={() => setBlockingDay(false)}
        />
      )}
      {selected && (
        <SelectedDialog
          selected={selected}
          barberId={selected.barber.id}
          date={date}
          items={lanes.find(({ barber }) => barber.id === selected.barber.id)?.items ?? []}
          onFinish={finish}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}
