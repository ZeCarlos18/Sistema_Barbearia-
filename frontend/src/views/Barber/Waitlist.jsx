import { useCallback, useState } from 'react';
import { FiArrowDown, FiArrowUp, FiPhone } from 'react-icons/fi';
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
import useSubmit from '../../hooks/useSubmit';
import { getSlotQueue, getWaitlistSlots, saveQueueOrder } from '../../services/waitlistService';
import { formatLongDay, todayISO, toTime } from '../../utils/dateUtils';
import { formatDuration, formatPhone, plural } from '../../utils/format';
import { getStoredUser } from '../../utils/session';
import styles from './Barber.module.css';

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
  const [entries, setEntries] = useState(saved);
  const changed = entries.some((entry, index) => entry.id !== saved[index].id);

  const { submit, pending, error } = useSubmit(async () => {
    await onSave(entries);
    toast('Ordem da fila salva.');
  });

  function move(index, step) {
    const next = [...entries];
    [next[index], next[index + step]] = [next[index + step], next[index]];
    setEntries(next);
  }

  return (
    <>
      {locked && (
        <Notice>Um cliente desta fila já foi chamado. A ordem fica travada até a resposta dele.</Notice>
      )}
      {!locked && entries.length > 1 && (
        <SelectField
          label="Reordenar por"
          value=""
          onChange={(event) =>
            setEntries([...entries].sort(SORTS[event.target.value].compare))
          }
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
      )}
      <ol className={styles.queue}>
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
                  icon={FiArrowUp}
                  label={`Subir ${entry.user_name}`}
                  disabled={index === 0}
                  onClick={() => move(index, -1)}
                />
                <IconButton
                  icon={FiArrowDown}
                  label={`Descer ${entry.user_name}`}
                  disabled={index === entries.length - 1}
                  onClick={() => move(index, 1)}
                />
              </div>
            )}
          </li>
        ))}
      </ol>
      {error && <Notice tone="danger">{error}</Notice>}
      {changed && (
        <div className={styles.saveBar}>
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

function DayQueues({ barberId, date }) {
  const [chosen, setChosen] = useState('');
  const load = useCallback(() => getWaitlistSlots(barberId, date), [barberId, date]);
  const state = useAsync(load);

  return (
    <AsyncView state={state}>
      {(slots) => {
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
          <div className={styles.queues}>
            <div className={styles.slotChoices} role="group" aria-label="Horário">
              {slots.map((slot) => (
                <button
                  key={slot.time}
                  type="button"
                  aria-pressed={toTime(slot.time) === time}
                  onClick={() => setChosen(toTime(slot.time))}
                >
                  <strong>{toTime(slot.time)}</strong>
                  {plural(Number(slot.waiting_count), 'pessoa', 'pessoas')}
                </button>
              ))}
            </div>
            <SlotQueue key={time} barberId={barberId} date={date} time={time} />
          </div>
        );
      }}
    </AsyncView>
  );
}

export default function Waitlist() {
  const user = getStoredUser();
  const [params, setParams] = useSearchParams();
  const isChief = user.role === 'admin';
  const date = params.get('date') || todayISO();
  const barberId = isChief ? params.get('barber') || '' : user.id;

  function update(key, value) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }

  return (
    <>
      <PageHeader
        title="Fila de espera"
        description="Quando um horário é cancelado, a primeira pessoa da fila recebe o aviso."
        back={isChief ? { to: `/agenda?barber=${barberId}&date=${date}`, label: 'Agenda' } : undefined}
      />
      <div className={styles.agenda}>
        <div className={styles.filters}>
          {isChief && <BarberSelect value={barberId} onChange={(id) => update('barber', id)} />}
          <DayPicker value={date} min={todayISO()} onChange={(day) => update('date', day)} />
        </div>
        <section>
          <h2 className={styles.dayTitle}>{formatLongDay(date)}</h2>
          {barberId ? (
            <DayQueues key={`${barberId}-${date}`} barberId={barberId} date={date} />
          ) : (
            <EmptyState title="Escolha um barbeiro">As filas do dia aparecem aqui.</EmptyState>
          )}
        </section>
      </div>
    </>
  );
}
