import { useCallback, useState } from 'react';
import { FiPlus } from 'react-icons/fi';
import { useSearchParams } from 'react-router-dom';
import AppointmentDialog from '../../components/AppointmentDialog';
import BarberSelect from '../../components/BarberSelect';
import DayPicker from '../../components/DayPicker/DayPicker';
import PageHeader from '../../components/PageHeader';
import Button from '../../components/ui/Button';
import Modal, { ConfirmDialog } from '../../components/ui/Modal';
import Notice from '../../components/ui/Notice';
import { AsyncView, EmptyState } from '../../components/ui/States';
import { useToast } from '../../components/ui/toastContext';
import { FEATURES, isEnabled } from '../../config/features';
import useAsync from '../../hooks/useAsync';
import useNow from '../../hooks/useNow';
import useSubmit from '../../hooks/useSubmit';
import useWide from '../../hooks/useWide';
import { getBarberSchedule } from '../../services/appointmentService';
import { createBlock, getBlocks, getWorkingHours, removeBlock } from '../../services/availabilityService';
import { getBarberDashboard } from '../../services/barberService';
import { formatDayTitle, formatLongDay, formatTime, isPast, toDay, todayISO } from '../../utils/dateUtils';
import { buildDay, endTime, isOpen, mergeDay } from '../../utils/schedule';
import { getStoredUser } from '../../utils/session';
import BlockDayDialog from './BlockDayDialog';
import DaySheet from './DaySheet';
import styles from './Agenda.module.css';

function blockDetails(block) {
  const oneDay = toDay(block.start_date) === toDay(block.end_date);
  const days = oneDay
    ? formatLongDay(block.start_date)
    : `${formatLongDay(block.start_date)} até ${formatLongDay(block.end_date).toLowerCase()}`;
  if (!block.start_time) return `${days}, o dia todo`;
  // A API bloqueia também a meia hora que começa na hora final.
  const end = formatTime(endTime(block.end_time, 30));
  return `${days}, das ${formatTime(block.start_time)} às ${end}`;
}

function SlotDialog({ barberId, date, time, next, onDone, onClose }) {
  const { submit, pending, error } = useSubmit(async () => {
    await createBlock({
      barberId,
      startDate: date,
      endDate: date,
      startTime: time,
      endTime: time,
      reason: 'Horário bloqueado',
      action: 'maintenance_warning',
    });
    onDone();
  });

  return (
    <Modal
      title={`${formatTime(time)} está livre`}
      onClose={onClose}
      footer={
        <>
          <Button
            full
            icon={FiPlus}
            to={`/bookings/new?barber=${barberId}&date=${date}&time=${time}`}
          >
            Agendar cliente
          </Button>
          <Button full variant="secondary" pending={pending} onClick={submit}>
            Bloquear horário
          </Button>
        </>
      }
    >
      <p>
        {formatLongDay(date)}.{' '}
        {next ? `O próximo cliente é às ${formatTime(next.time)}.` : 'Não há mais clientes depois.'}
      </p>
      {error && <Notice tone="danger">{error}</Notice>}
    </Modal>
  );
}

/** As janelas que abrem ao tocar num item do dia. */
function SelectedDialog({ selected, barberId, date, items, onFinish, onClose }) {
  if (selected.appointment) {
    return (
      <AppointmentDialog
        appointment={selected.appointment}
        onChange={() => onFinish()}
        onClose={onClose}
      />
    );
  }
  if (selected.block) {
    return (
      <ConfirmDialog
        title="Reabrir horário?"
        confirmLabel="Reabrir horário"
        onClose={onClose}
        onConfirm={async () => {
          await removeBlock(selected.block.id);
          onFinish('Horário reaberto.');
        }}
      >
        <p>
          Remove o bloqueio inteiro: {blockDetails(selected.block)}. Agendamentos que ele cancelou não
          voltam.
        </p>
      </ConfirmDialog>
    );
  }
  return (
    <SlotDialog
      barberId={barberId}
      date={date}
      time={selected.time}
      next={items.find((item) => item.kind === 'visit' && item.time > selected.time)}
      onDone={() => onFinish(`Horário das ${formatTime(selected.time)} bloqueado.`)}
      onClose={onClose}
    />
  );
}

export default function Agenda() {
  const user = getStoredUser();
  const toast = useToast();
  const wide = useWide();
  const [params, setParams] = useSearchParams();
  const [selected, setSelected] = useState(null);
  const [blockingDay, setBlockingDay] = useState(false);
  const isChief = user.role === 'admin';
  const date = params.get('date') || todayISO();
  const barberId = isChief ? params.get('barber') || '' : user.id;

  const load = useCallback(async () => {
    if (!barberId) return null;
    const [schedule, dashboard, blocks, hours] = await Promise.all([
      getBarberSchedule(barberId, date),
      date === todayISO() ? getBarberDashboard(barberId) : null,
      getBlocks(barberId),
      getWorkingHours(barberId),
    ]);
    return { hours, blocks, appointments: mergeDay(schedule, dashboard, date) };
  }, [barberId, date]);
  const state = useAsync(load);
  useNow();

  const items = state.data ? buildDay({ date, ...state.data }) : [];

  function update(key, value) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }

  function finish(message) {
    setSelected(null);
    setBlockingDay(false);
    if (message) toast(message);
    state.reload();
  }

  const canBlock = items.some(({ kind, end }) => kind !== 'block' && !isPast(date, end));
  const blockDay = canBlock && (
    <Button variant="secondary" onClick={() => setBlockingDay(true)}>
      Bloquear o dia
    </Button>
  );
  const queue = (
    <Button
      variant="secondary"
      to={isChief ? `/waitlist?barber=${barberId}&date=${date}` : `/waitlist?date=${date}`}
    >
      Ver fila de espera
    </Button>
  );

  return (
    <div className={styles.agenda}>
      <div className={styles.side}>
        <PageHeader title={formatDayTitle(date)} actions={!wide && blockDay} />
        {isChief && <BarberSelect value={barberId} onChange={(id) => update('barber', id)} />}
        <DayPicker wideMonth value={date} onChange={(day) => update('date', day)} />
        {date !== todayISO() && (
          <Button variant="link" onClick={() => update('date', '')}>
            Voltar para hoje
          </Button>
        )}
        {wide && blockDay}
        {wide && queue}
      </div>

      <div className={styles.day}>
        {barberId ? (
          <AsyncView state={state} rows={6}>
            {({ appointments }) =>
              items.length === 0 ? (
                <EmptyState title="Sem expediente neste dia">Escolha outro dia no calendário.</EmptyState>
              ) : (
                <>
                  <p className={styles.hint}>
                    {isEnabled(FEATURES.reopenSlot)
                      ? 'Toque num horário para agendar, bloquear ou reabrir.'
                      : 'Toque num horário para agendar ou bloquear.'}
                  </p>
                  <DaySheet items={items} date={date} appointments={appointments} onSelect={setSelected} />
                </>
              )
            }
          </AsyncView>
        ) : (
          <EmptyState title="Escolha um barbeiro">A agenda do dia aparece aqui.</EmptyState>
        )}
        {!wide && queue}
      </div>

      {blockingDay && (
        <BlockDayDialog
          barberId={barberId}
          date={date}
          appointments={state.data.appointments.filter(isOpen)}
          onDone={() => finish('Dia bloqueado.')}
          onClose={() => setBlockingDay(false)}
        />
      )}
      {selected && (
        <SelectedDialog
          selected={selected}
          barberId={barberId}
          date={date}
          items={items}
          onFinish={finish}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}
