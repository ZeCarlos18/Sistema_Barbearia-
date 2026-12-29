import { useCallback, useState } from 'react';
import { FiChevronDown, FiChevronUp, FiPhone } from 'react-icons/fi';
import { useSearchParams } from 'react-router-dom';
import BarberSelect from '../../components/BarberSelect';
import DayPicker from '../../components/DayPicker/DayPicker';
import PageHeader from '../../components/PageHeader';
import Button from '../../components/ui/Button';
import { SelectField } from '../../components/ui/Field';
import IconButton from '../../components/ui/IconButton';
import Notice from '../../components/ui/Notice';
import { AsyncView, EmptyState } from '../../components/ui/States';
import { useToast } from '../../components/ui/toastContext';
import useAsync from '../../hooks/useAsync';
import useSlide from '../../hooks/useSlide';
import useSubmit from '../../hooks/useSubmit';
import useWide from '../../hooks/useWide';
import { getBarbers } from '../../services/bookingService';
import { getQueues, getSlotQueue, saveQueueOrder } from '../../services/waitlistService';
import { formatLongDay, formatTime, todayISO, toTime } from '../../utils/dateUtils';
import { formatDuration, formatPhone, plural } from '../../utils/format';
import { getStoredUser } from '../../utils/session';
import styles from './Waitlist.module.css';

const SORTS = {
  arrival: { label: 'Quem chegou primeiro', compare: (a, b) => a.id - b.id },
  frequent: {
    label: 'Clientes mais frequentes',
    compare: (a, b) => b.haircut_count - a.haircut_count || a.id - b.id,
  },
};

function waitingTime(minutes) {
  if (minutes < 1) return 'Entrou agora';
  if (minutes < 1440) return `Espera há ${formatDuration(minutes)}`;
  return `Espera há ${plural(Math.floor(minutes / 1440), 'dia', 'dias')}`;
}

/** Mostra a ordem salva e grava exatamente a que está na tela. */
function QueueEditor({ entries: saved, locked, onSave }) {
  const toast = useToast();
  const wide = useWide();
  const [entries, setEntries] = useState(saved);
  const [moved, setMoved] = useState('');
  const list = useSlide(entries);
  const changed = entries.some((entry, index) => entry.id !== saved[index].id);

  const { submit, pending, error } = useSubmit(async () => {
    await onSave(entries);
    toast('Ordem da fila salva.');
  });

  function move({ currentTarget: button }, index, step) {
    const next = [...entries];
    [next[index], next[index + step]] = [next[index + step], next[index]];
    setEntries(next);
    setMoved(`${entries[index].user_name}: posição ${index + step + 1} de ${entries.length}`);
    // Na ponta da fila o botão usado desliga; o foco passa para o outro.
    requestAnimationFrame(() => {
      if (button.disabled) (button.previousElementSibling || button.nextElementSibling)?.focus();
    });
  }

  const sort = !locked && entries.length > 1 && (
    <div className={styles.sort}>
      <SelectField
        label="Reordenar por"
        value=""
        onChange={(event) => setEntries([...entries].sort(SORTS[event.target.value].compare))}
      >
        <option value="" disabled>
          Escolha um critério
        </option>
        {Object.entries(SORTS).map(([key, { label }]) => (
          <option key={key} value={key}>
            {label}
          </option>
        ))}
      </SelectField>
    </div>
  );

  return (
    <>
      {locked && (
        <Notice>Um cliente desta fila já foi chamado. A ordem fica travada até a resposta dele.</Notice>
      )}
      {wide && sort}
      <ol ref={list} className={styles.queue}>
        {entries.map((entry, index) => (
          <li key={entry.id}>
            <strong className={styles.position}>{index + 1}</strong>
            <div className={styles.client}>
              <h3>{entry.user_name}</h3>
              <p>
                {entry.service_name}. {waitingTime(entry.minutes_waiting)}
              </p>
              {entry.user_phone && (
                <a className={styles.phone} href={`tel:${entry.user_phone}`}>
                  <FiPhone size={16} aria-hidden="true" />
                  {formatPhone(entry.user_phone)}
                </a>
              )}
            </div>
            {!locked && entries.length > 1 && (
              <div className={styles.move}>
                <IconButton
                  icon={FiChevronUp}
                  size={24}
                  label={`Subir ${entry.user_name}`}
                  disabled={index === 0}
                  onClick={(event) => move(event, index, -1)}
                />
                <IconButton
                  icon={FiChevronDown}
                  size={24}
                  label={`Descer ${entry.user_name}`}
                  disabled={index === entries.length - 1}
                  onClick={(event) => move(event, index, 1)}
                />
              </div>
            )}
          </li>
        ))}
      </ol>
      <p className="visually-hidden" aria-live="polite">
        {moved}
      </p>
      {!wide && sort}
      {error && <Notice tone="danger">{error}</Notice>}
      {changed && (
        <div className={styles.saveBar}>
          <p>Você mudou a ordem. Salve para valer.</p>
          <Button variant="secondary" onClick={() => setEntries(saved)}>
            Desfazer
          </Button>
          <Button pending={pending} onClick={submit}>
            Salvar ordem
          </Button>
        </div>
      )}
    </>
  );
}

function SlotQueue({ barberId, date, time }) {
  const load = useCallback(() => getSlotQueue(barberId, date, time), [barberId, date, time]);
  const state = useAsync(load);

  return (
    <AsyncView state={state}>
      {({ entries, locked }) =>
        entries.length === 0 ? (
          <EmptyState title="Fila vazia">Quem esperava por este horário já saiu da fila.</EmptyState>
        ) : (
          <QueueEditor
            key={entries.map((entry) => entry.id).join('-')}
            entries={entries}
            locked={locked}
            onSave={async (ordered) => {
              await saveQueueOrder(barberId, date, time, ordered);
              state.reload();
            }}
          />
        )
      }
    </AsyncView>
  );
}

function DayQueues({ barberId, date, slots }) {
  const [chosen, setChosen] = useState('');
  if (slots.length === 0) {
    return (
      <EmptyState title="Ninguém na fila neste dia">
        A fila se forma quando um cliente quer um horário já ocupado.
      </EmptyState>
    );
  }
  const times = slots.map((slot) => toTime(slot.time));
  const time = times.includes(chosen) ? chosen : times[0];

  return (
    <>
      <div className={styles.times} role="group" aria-label="Horário">
        {slots.map((slot) => (
          <button
            key={slot.time}
            type="button"
            aria-pressed={toTime(slot.time) === time}
            onClick={() => setChosen(toTime(slot.time))}
          >
            <strong>{formatTime(slot.time)}</strong> {slot.waiting_count} na fila
          </button>
        ))}
      </div>
      <SlotQueue key={time} barberId={barberId} date={date} time={time} />
    </>
  );
}

export default function Waitlist() {
  const user = getStoredUser();
  const [params, setParams] = useSearchParams();
  const isChief = user.role === 'admin';
  const date = params.get('date') || todayISO();

  const load = useCallback(
    async () => getQueues(isChief ? await getBarbers() : [{ id: user.id }], date),
    [isChief, user.id, date],
  );
  const queues = useAsync(load);
  const team = { ...queues, data: queues.data?.map(({ barber }) => barber) };

  // Sem escolha, o chefe começa por quem tem gente esperando.
  const chosen = isChief && params.get('barber');
  const current = chosen
    ? queues.data?.find(({ barber }) => String(barber.id) === chosen)
    : queues.data?.find(({ slots }) => slots.length > 0) || queues.data?.[0];

  function update(key, value) {
    const next = new URLSearchParams(params);
    next.set(key, value);
    setParams(next, { replace: true });
  }

  return (
    <div className={styles.page}>
      <div className={styles.side}>
        <PageHeader title="Fila de espera" />
        {isChief && (
          <BarberSelect
            state={team}
            value={current?.barber.id ?? ''}
            onChange={(id) => update('barber', id)}
          />
        )}
        <DayPicker
          wideMonth
          value={date}
          min={todayISO()}
          onChange={(day) => update('date', day)}
        />
      </div>
      <section className={styles.day}>
        <h2>{formatLongDay(date)}</h2>
        <AsyncView state={queues}>
          {() =>
            current ? (
              <DayQueues
                key={current.barber.id}
                barberId={current.barber.id}
                date={date}
                slots={current.slots}
              />
            ) : (
              <EmptyState title="Escolha um barbeiro">As filas do dia aparecem aqui.</EmptyState>
            )
          }
        </AsyncView>
      </section>
    </div>
  );
}
