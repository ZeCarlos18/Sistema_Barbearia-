import { useCallback, useState } from 'react';
import { FiPhone } from 'react-icons/fi';
import { useSearchParams } from 'react-router-dom';
import AppointmentActions from '../../components/AppointmentActions/AppointmentActions';
import BarberSelect from '../../components/BarberSelect';
import DayPicker from '../../components/DayPicker/DayPicker';
import PageHeader from '../../components/PageHeader';
import Button from '../../components/ui/Button';
import Modal, { ConfirmDialog } from '../../components/ui/Modal';
import { AsyncView, EmptyState } from '../../components/ui/States';
import StatusBadge from '../../components/ui/StatusBadge';
import { useToast } from '../../components/ui/toastContext';
import { FEATURES, isEnabled } from '../../config/features';
import useAsync from '../../hooks/useAsync';
import { getBarberSchedule } from '../../services/appointmentService';
import { getBarberDashboard } from '../../services/barberService';
import { createBlock, getBlocks, getWorkingHours, removeBlock } from '../../services/availabilityService';
import { formatLongDay, isPast, todayISO, toDay, toTime } from '../../utils/dateUtils';
import { formatDuration, formatMoney, formatPhone } from '../../utils/format';
import { daySlots, findBlock, isWorkingDay, mergeDay } from '../../utils/schedule';
import { getStoredUser } from '../../utils/session';
import BlockDayDialog from './BlockDayDialog';
import Timeline from './Timeline';
import styles from './Barber.module.css';

/** Junta expediente, bloqueios e agendamentos numa linha por meia hora. */
function buildRows({ date, hours, blocks, appointments }) {
  const working = isWorkingDay(hours, date);
  const slots = working ? daySlots(hours.start, hours.end) : [];
  // Um agendamento fora da grade (expediente que mudou) continua visível.
  const times = [...new Set([...slots, ...appointments.map((item) => toTime(item.time))])].sort();

  return times.map((time) => ({
    time,
    appointments: appointments.filter((item) => toTime(item.time) === time),
    block: findBlock(blocks, date, time),
    past: isPast(date, time),
  }));
}

function blockDetails(block) {
  const oneDay = toDay(block.start_date) === toDay(block.end_date);
  const days = oneDay
    ? formatLongDay(block.start_date)
    : `${formatLongDay(block.start_date)} até ${formatLongDay(block.end_date).toLowerCase()}`;
  if (!block.start_time) return `${days}, o dia todo`;
  const [start, end] = [toTime(block.start_time), toTime(block.end_time)];
  return start === end ? `${days}, às ${start}` : `${days}, das ${start} às ${end}`;
}

function DayAgenda({ barberId, date }) {
  const toast = useToast();
  const [selected, setSelected] = useState(null);
  const [blockingDay, setBlockingDay] = useState(false);

  const load = useCallback(async () => {
    const [schedule, dashboard, blocks, hours] = await Promise.all([
      getBarberSchedule(barberId, date),
      date === todayISO() ? getBarberDashboard(barberId) : null,
      getBlocks(barberId),
      getWorkingHours(barberId),
    ]);
    const appointments = mergeDay(schedule, dashboard, date);
    return { appointments, rows: buildRows({ date, hours, blocks, appointments }) };
  }, [barberId, date]);
  const state = useAsync(load);

  function finish(message) {
    setSelected(null);
    setBlockingDay(false);
    if (message) toast(message);
    state.reload();
  }

  return (
    <section>
      <AsyncView state={state} rows={6}>
        {({ rows, appointments }) => {
          const canBlock = rows.some((row) => !row.block && !row.past);
          return (
            <>
              <div className={styles.dayHeader}>
                <h2>{formatLongDay(date)}</h2>
                {canBlock && (
                  <Button variant="secondary" onClick={() => setBlockingDay(true)}>
                    Bloquear o dia
                  </Button>
                )}
              </div>
              {rows.length === 0 ? (
                <EmptyState title="Sem expediente neste dia">
                  O cadastro deste barbeiro não tem atendimento neste dia da semana.
                </EmptyState>
              ) : (
                <Timeline rows={rows} onSelect={setSelected} />
              )}
              {blockingDay && (
                <BlockDayDialog
                  barberId={barberId}
                  date={date}
                  appointments={appointments.filter((item) => ['pending', 'confirmed'].includes(item.status))}
                  onDone={() => finish('Dia bloqueado.')}
                  onClose={() => setBlockingDay(false)}
                />
              )}
            </>
          );
        }}
      </AsyncView>

      {selected?.appointment && (
        <Modal title={selected.appointment.user_name} onClose={() => setSelected(null)}>
          <StatusBadge status={selected.appointment.status} />
          <p>
            {formatLongDay(date)}, às {selected.time}
            <br />
            {selected.appointment.service_name},{' '}
            {selected.appointment.service_duration &&
              `${formatDuration(selected.appointment.service_duration)}, `}
            {formatMoney(selected.appointment.price)}
          </p>
          {selected.appointment.user_phone && (
            <a className={styles.phone} href={`tel:${selected.appointment.user_phone}`}>
              <FiPhone size={20} aria-hidden="true" />
              {formatPhone(selected.appointment.user_phone)}
            </a>
          )}
          {['pending', 'confirmed'].includes(selected.appointment.status) && (
            <AppointmentActions appointment={selected.appointment} onChange={() => finish()} />
          )}
        </Modal>
      )}

      {selected?.block && !selected.appointment && (
        <ConfirmDialog
          title="Reabrir horário?"
          confirmLabel="Remover bloqueio"
          onClose={() => setSelected(null)}
          onConfirm={async () => {
            await removeBlock(selected.block.id);
            finish('Horário reaberto.');
          }}
        >
          <p>
            Remove o bloqueio inteiro: {blockDetails(selected.block)}. Agendamentos que ele cancelou não
            voltam.
          </p>
        </ConfirmDialog>
      )}

      {selected && !selected.appointment && !selected.block && (
        <SlotDialog
          barberId={barberId}
          date={date}
          time={selected.time}
          onDone={() => finish(`Horário das ${selected.time} bloqueado.`)}
          onClose={() => setSelected(null)}
        />
      )}
    </section>
  );
}

function SlotDialog({ barberId, date, time, onDone, onClose }) {
  return (
    <ConfirmDialog
      title={`${time} está livre`}
      confirmLabel="Bloquear horário"
      onClose={onClose}
      onConfirm={async () => {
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
      }}
    >
      <p>{formatLongDay(date)}. Marque um cliente ou bloqueie para ninguém agendar.</p>
      <Button to={`/bookings/new?barber=${barberId}&date=${date}&time=${time}`}>Agendar cliente</Button>
    </ConfirmDialog>
  );
}

export default function Agenda() {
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
        title="Agenda"
        description={
          isEnabled(FEATURES.reopenSlot)
            ? 'Toque num horário para agendar, bloquear ou reabrir.'
            : 'Toque num horário para agendar ou bloquear.'
        }
        actions={
          <Button
            variant="secondary"
            to={isChief ? `/waitlist?barber=${barberId}&date=${date}` : `/waitlist?date=${date}`}
          >
            Ver fila de espera
          </Button>
        }
      />
      <div className={styles.agenda}>
        <div className={styles.filters}>
          {isChief && <BarberSelect value={barberId} onChange={(id) => update('barber', id)} />}
          <DayPicker value={date} onChange={(day) => update('date', day)} />
          {date !== todayISO() && (
            <Button variant="quiet" onClick={() => update('date', '')}>
              Voltar para hoje
            </Button>
          )}
        </div>
        {barberId ? (
          <DayAgenda key={`${barberId}-${date}`} barberId={barberId} date={date} />
        ) : (
          <EmptyState title="Escolha um barbeiro">A agenda do dia aparece aqui.</EmptyState>
        )}
      </div>
    </>
  );
}
