import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import AppointmentDialog from '../../components/AppointmentDialog';
import Clock from '../../components/Clock';
import NextQueue from '../../components/NextQueue/NextQueue';
import PageHeader from '../../components/PageHeader';
import Roll from '../../components/Roll/Roll';
import { FreeSeat, VisitRow, untilOf } from '../../components/Seat/Seat';
import Button from '../../components/ui/Button';
import { AsyncView, EmptyState } from '../../components/ui/States';
import Ticket from '../../components/ui/Ticket';
import VisitStubs, { StubLegend } from '../../components/VisitStubs/VisitStubs';
import useAsync from '../../hooks/useAsync';
import useNow from '../../hooks/useNow';
import useWide from '../../hooks/useWide';
import { fetchSummary } from '../../services/adminService';
import { getShopDay } from '../../services/shopService';
import { getNextQueue } from '../../services/waitlistService';
import { formatTime } from '../../utils/dateUtils';
import { firstName, formatPrice } from '../../utils/format';
import { buildDay, describeDay, firstGap, visitState } from '../../utils/schedule';
import styles from './Summary.module.css';

/** Quantas cadeiras cabem ao lado do relógio; com mais, ele fica em cima. */
const BESIDE_CLOCK = 3;

/** Os valores são do servidor. Enquanto a rota do resumo não existe, a tela mostra só contagens. */
async function loadMoney(date) {
  try {
    return await fetchSummary(date);
  } catch (error) {
    if (error.status !== 404) throw error;
    return null;
  }
}

/** O que está acontecendo com cada barbeiro: alguém na cadeira, um vago ou o próximo cliente. */
function readSeat(barber, day) {
  const inState = (wanted) => barber.appointments.find((item) => visitState(item) === wanted);
  const seated = inState('now');
  const gap = seated ? undefined : firstGap(buildDay({ date: day, ...barber }));
  return { barber, gap, visit: seated || (gap ? undefined : inState('next')) };
}

function SeatTicket({ visit, barber, onOpen }) {
  return (
    <Ticket
      tone={visitState(visit) === 'now' ? 'now' : undefined}
      stub={
        <div className={styles.line}>
          <span>{visit.service_name}</span>
          <strong>{untilOf(visit)}</strong>
        </div>
      }
    >
      <div className={styles.line}>
        <strong className={styles.hour}>{formatTime(visit.time)}</strong>
        <strong>com {firstName(barber.name)}</strong>
      </div>
      <h3>
        <button type="button" className={styles.name} onClick={onOpen}>
          {visit.user_name}
        </button>
      </h3>
    </Ticket>
  );
}

function Seats({ barbers, day, wide, onOpen }) {
  const seats = barbers.map((barber) => readSeat(barber, day));
  const busy = seats.filter(({ visit, gap }) => visit || gap);
  if (busy.length === 0) return null;
  // No celular, quem está sendo atendido vem antes dos horários vagos.
  const ordered = wide ? busy : [...busy].sort((a, b) => Boolean(b.visit) - Boolean(a.visit));

  return (
    <section className={styles.place}>
      <h2>As cadeiras agora</h2>
      <div className={styles.seats}>
        {ordered.map(({ barber, visit, gap }) => {
          if (gap) {
            const to = `/bookings/new?barber=${barber.id}&date=${day}&time=${gap.time}`;
            return <FreeSeat key={barber.id} gap={gap} to={to} barber={barber.name} wide={wide} />;
          }
          const open = () => onOpen(visit.id);
          if (wide) return <SeatTicket key={barber.id} visit={visit} barber={barber} onOpen={open} />;
          return (
            <VisitRow
              key={barber.id}
              appointment={visit}
              detail={`${visit.service_name} com ${firstName(barber.name)}`}
              onOpen={open}
            />
          );
        })}
      </div>
    </section>
  );
}

function Amount({ billed, forecast, note }) {
  return (
    <>
      <strong>{formatPrice(billed)}</strong>
      <span>
        de {formatPrice(forecast)}
        {note}
      </span>
    </>
  );
}

function Billing({ barbers, money, wide }) {
  const all = barbers.flatMap(({ appointments }) => appointments);
  const amounts = new Map(money?.barbers.map((item) => [item.id, item]));

  return (
    <section className={styles.billing}>
      <header>
        <h2>{money ? 'Faturado hoje' : 'Atendimentos de hoje'}</h2>
        <p className={styles.amount}>
          {money ? (
            <Amount {...money.totals} note=" previstos" />
          ) : (
            <span>{describeDay(all) || 'Sem clientes hoje'}</span>
          )}
        </p>
        <StubLegend />
      </header>
      <ul>
        {barbers.map((barber) => {
          const amount = amounts.get(barber.id);
          const count = describeDay(barber.appointments) || 'Sem clientes hoje';
          return (
            <li key={barber.id}>
              <Link to={`/team/${barber.id}`}>
                <h3>{wide ? barber.name : firstName(barber.name)}</h3>
                <VisitStubs small appointments={barber.appointments} />
                <span className="visually-hidden">{amount && `${count}.`}</span>
                <span className={styles.amount}>
                  {amount ? <Amount {...amount} /> : <span>{count}</span>}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** A fila é um atalho: sem fila, ou sem resposta, não aparece. */
function Queue({ barbers, day }) {
  const load = useCallback(() => getNextQueue(barbers, day), [barbers, day]);
  const { data } = useAsync(load);
  if (!data) return null;
  return (
    <NextQueue
      time={data.time}
      entries={data.entries}
      barber={data.barber.name}
      to={`/waitlist?barber=${data.barber.id}&date=${day}`}
    />
  );
}

export default function Summary() {
  const { day, time } = useNow();
  const wide = useWide();
  const [openId, setOpenId] = useState(null);
  const load = useCallback(async () => {
    const [barbers, money] = await Promise.all([getShopDay(day), loadMoney(day)]);
    return { barbers, money };
  }, [day]);
  const state = useAsync(load);

  return (
    <>
      <PageHeader hidden title="Resumo de hoje" />
      <AsyncView state={state}>
        {({ barbers, money }) => {
          const visits = barbers
            .flatMap(({ appointments }) => appointments)
            .sort((a, b) => a.time.localeCompare(b.time));
          const opened = visits.find(({ id }) => id === openId);
          const names = new Map(barbers.map(({ id, name }) => [id, firstName(name)]));

          return (
            <div className={styles.summary}>
              <div className={barbers.length > BESIDE_CLOCK ? styles.top : `${styles.top} ${styles.beside}`}>
                <Clock day={day} time={time} />
                {barbers.length > 0 ? (
                  <Seats barbers={barbers} day={day} wide={wide} onOpen={setOpenId} />
                ) : (
                  <EmptyState
                    title="Nenhum barbeiro na equipe"
                    action={<Button to="/team/new">Cadastrar barbeiro</Button>}
                  >
                    Cadastre a equipe para os clientes poderem agendar.
                  </EmptyState>
                )}
              </div>

              {wide && visits.length > 0 && (
                <section>
                  <div className={styles.line}>
                    <h2>O rolo de hoje</h2>
                    <span>{describeDay(visits)}</span>
                  </div>
                  <Roll
                    bleed
                    items={visits.map((appointment) => ({ time: appointment.time, appointment }))}
                    note={({ barber_id: id }, warning) =>
                      warning ? `${names.get(id)}, ${warning.toLowerCase()}` : names.get(id)
                    }
                    onOpen={({ id }) => setOpenId(id)}
                  />
                </section>
              )}

              {barbers.length > 0 && (
                <div className={styles.bottom}>
                  <Billing barbers={barbers} money={money} wide={wide} />
                  {wide && <Queue barbers={barbers} day={day} />}
                </div>
              )}

              {opened && (
                <AppointmentDialog
                  appointment={opened}
                  onChange={() => {
                    setOpenId(null);
                    state.reload();
                  }}
                  onClose={() => setOpenId(null)}
                />
              )}
            </div>
          );
        }}
      </AsyncView>
    </>
  );
}
