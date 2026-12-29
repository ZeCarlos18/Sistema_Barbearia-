import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import BarberSelect from '../../components/BarberSelect';
import DayPicker from '../../components/DayPicker/DayPicker';
import PageHeader from '../../components/PageHeader';
import Button from '../../components/ui/Button';
import { AsyncView, EmptyState } from '../../components/ui/States';
import { useToast } from '../../components/ui/toastContext';
import { FEATURES, isEnabled } from '../../config/features';
import useAsync from '../../hooks/useAsync';
import useNow from '../../hooks/useNow';
import useWide from '../../hooks/useWide';
import { getBarberSchedule } from '../../services/appointmentService';
import { getBlocks, getWorkingHours } from '../../services/availabilityService';
import { getBarberDashboard } from '../../services/barberService';
import { getBarbers } from '../../services/bookingService';
import { formatDayTitle, isPast, todayISO } from '../../utils/dateUtils';
import { buildDay, isOpen, mergeDay } from '../../utils/schedule';
import { getStoredUser } from '../../utils/session';
import ShopAgenda from '../Chief/ShopAgenda';
import BlockDayDialog from './BlockDayDialog';
import DaySheet from './DaySheet';
import SelectedDialog from './SelectedDialog';
import styles from './Agenda.module.css';

const noBarbers = () => [];

function BarberAgenda() {
  const user = getStoredUser();
  const toast = useToast();
  const wide = useWide();
  const [params, setParams] = useSearchParams();
  const [selected, setSelected] = useState(null);
  const [blockingDay, setBlockingDay] = useState(false);
  const isChief = user.role === 'admin';
  const date = params.get('date') || todayISO();
  const barbers = useAsync(isChief ? getBarbers : noBarbers);
  const barberId = isChief ? params.get('barber') || barbers.data?.[0]?.id || '' : user.id;

  const load = useCallback(async () => {
    if (!barberId) return null;
    const [schedule, dashboard, blocks, hours] = await Promise.all([
      getBarberSchedule(barberId, date),
      date === todayISO() ? getBarberDashboard(barberId) : null,
      getBlocks(barberId),
      getWorkingHours(barberId),
    ]);
    return { hours, blocks, appointments: mergeDay(schedule, dashboard?.appointments.today || [], date) };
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
  const chooser = isChief && (
    <BarberSelect
      boxed={!wide}
      state={barbers}
      value={barberId}
      onChange={(id) => update('barber', id)}
    />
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
        <PageHeader title={formatDayTitle(date)} actions={!wide && (chooser || blockDay)} />
        {wide && chooser}
        <DayPicker wideMonth value={date} onChange={(day) => update('date', day)} />
        {date !== todayISO() && (
          <Button variant="link" onClick={() => update('date', '')}>
            Voltar para hoje
          </Button>
        )}
        {wide && isChief && (
          <Button variant="secondary" to={`/agenda?date=${date}`}>
            Ver todos os barbeiros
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
                      ? 'Escolha um horário para agendar, bloquear ou reabrir.'
                      : 'Escolha um horário para agendar ou bloquear.'}
                  </p>
                  <DaySheet items={items} date={date} appointments={appointments} onSelect={setSelected} />
                </>
              )
            }
          </AsyncView>
        ) : (
          <EmptyState title="Escolha um barbeiro">A agenda do dia aparece aqui.</EmptyState>
        )}
        {!wide && isChief && blockDay}
        {!wide && queue}
      </div>

      {blockingDay && (
        <BlockDayDialog
          barbers={[{ id: barberId, appointments: state.data.appointments.filter(isOpen) }]}
          date={date}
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

/** No computador, o chefe vê todos os barbeiros juntos até escolher um. */
export default function Agenda() {
  const wide = useWide();
  const [params] = useSearchParams();
  const everyone = wide && getStoredUser().role === 'admin' && !params.get('barber');
  return everyone ? <ShopAgenda /> : <BarberAgenda />;
}
