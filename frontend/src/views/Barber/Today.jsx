import { useCallback, useState } from 'react';
import { FiCheck, FiPhone, FiPlus } from 'react-icons/fi';
import { Link } from 'react-router-dom';
import { CompleteButton } from '../../components/AppointmentActions/AppointmentActions';
import AppointmentDialog from '../../components/AppointmentDialog';
import PageHeader from '../../components/PageHeader';
import Button from '../../components/ui/Button';
import { AsyncView, EmptyState } from '../../components/ui/States';
import Ticket from '../../components/ui/Ticket';
import useAsync from '../../hooks/useAsync';
import useNow from '../../hooks/useNow';
import useWide from '../../hooks/useWide';
import { getBarberSchedule } from '../../services/appointmentService';
import { getBlocks, getWorkingHours } from '../../services/availabilityService';
import { getBarberDashboard } from '../../services/barberService';
import { getSlotQueue, getWaitlistSlots } from '../../services/waitlistService';
import { formatLongDay, formatTime, isPast, toTime } from '../../utils/dateUtils';
import { firstName, formatPrice } from '../../utils/format';
import { buildDay, describeDay, endTime, mergeDay, mergeFree, visitState } from '../../utils/schedule';
import { getStoredUser } from '../../utils/session';
import styles from './Today.module.css';

const untilOf = ({ time, service_duration: duration }) => `até ${formatTime(endTime(time, duration || 30))}`;
const priceOf = (appointment) => `${appointment.service_name}, ${formatPrice(appointment.price)}`;

function describeNext({ next, end }, short = false) {
  if (next?.kind !== 'visit') return `até ${formatTime(end)}`;
  const name = next.appointment.user_name;
  return `até ${short ? firstName(name) : name}, às ${formatTime(next.time)}`;
}

/** Quem está na cadeira ou, com ela vazia, quem vem a seguir. */
function Chair({ appointment, wide, onChange, onOpen }) {
  const seated = visitState(appointment) === 'now';
  const { user_name: name, user_phone: phone } = appointment;
  const time = formatTime(appointment.time);

  if (!wide) {
    return (
      <>
        <button
          type="button"
          className={seated ? `${styles.chair} ${styles.now}` : styles.chair}
          onClick={onOpen}
        >
          <span>
            <strong>{name}</strong>
            <span>{priceOf(appointment)}</span>
          </span>
          <span>
            <strong>{time}</strong>
            <span>{untilOf(appointment)}</span>
          </span>
        </button>
        {seated && (
          <CompleteButton full appointment={appointment} onDone={onChange}>
            Concluir atendimento
          </CompleteButton>
        )}
      </>
    );
  }

  return (
    <Ticket
      tone={seated ? 'now' : undefined}
      stub={
        <div className={styles.stub}>
          {seated && <CompleteButton appointment={appointment} onDone={onChange} />}
          {phone && (
            <Button variant={seated ? 'quiet' : 'secondary'} icon={FiPhone} href={`tel:${phone}`}>
              Ligar
            </Button>
          )}
          {!seated && (
            <Button variant="secondary" onClick={onOpen}>
              Ver detalhes
            </Button>
          )}
        </div>
      }
    >
      <div className={styles.line}>
        <strong className={styles.hour}>{time}</strong>
        <strong>{untilOf(appointment)}</strong>
      </div>
      <h3 className={styles.name}>{name}</h3>
      <p>{priceOf(appointment)}</p>
    </Ticket>
  );
}

const bookingAt = (day, { time }) => `/bookings/new?date=${day}&time=${time}`;

function FreeTime({ gap, day, wide }) {
  return (
    <div className={styles.free}>
      <h3>
        <span className={styles.hour}>{formatTime(gap.time)}</span> {wide ? 'Livre' : 'livre'}
      </h3>
      <p>{describeNext(gap, !wide)}</p>
      <Button icon={FiPlus} to={bookingAt(day, gap)}>
        Encaixar<span className={wide ? undefined : 'visually-hidden'}> cliente</span>
      </Button>
    </div>
  );
}

/** O dia inteiro numa tira de bilhetes, como o rolo da máquina de senhas. */
function Roll({ items, day, onOpen }) {
  return (
    <ol className={styles.roll}>
      {items.map((item) => {
        const time = <strong className={styles.rollTime}>{formatTime(item.time)}</strong>;
        if (item.kind === 'free') {
          return (
            <li key={item.time} className={styles.rollGap}>
              <Link className={styles.rollFree} to={bookingAt(day, item)}>
                {time}
                <span>
                  <strong>Livre até {formatTime(item.end)}</strong>
                  <span>Encaixar cliente</span>
                </span>
              </Link>
            </li>
          );
        }
        if (item.kind === 'block') {
          return (
            <li key={item.time} className={styles.rollBlock}>
              {time}
              <span>Bloqueado até {formatTime(item.end)}</span>
            </li>
          );
        }
        const { appointment } = item;
        const state = visitState(appointment);
        return (
          <li key={appointment.id}>
            <button
              type="button"
              className={`${styles.rollTicket} ${styles[state]}`}
              onClick={() => onOpen(appointment)}
            >
              {time}
              <span>
                <strong>{appointment.user_name}</strong>
                <span>
                  {state === 'done' && <FiCheck size={14} strokeWidth={3} aria-hidden="true" />}
                  {state === 'late' && 'Falta concluir'}
                  {state === 'missed' && 'Não compareceu'}
                  {!['late', 'missed'].includes(state) && appointment.service_name}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Só valores que o servidor calculou. Enquanto ele não manda o faturado, o destaque é o
 * previsto, com esse nome.
 */
function Revenue({ statistics, appointments }) {
  const billed = statistics.billedToday;
  const forecast = statistics.forecastToday ?? statistics.dailyProfit;
  const known = billed !== undefined;

  return (
    <section className={styles.revenue}>
      <h2>{known ? 'Seu faturado hoje' : 'Seu previsto hoje'}</h2>
      <p className={styles.money}>
        <strong>{formatPrice(known ? billed : forecast)}</strong>
        {known && <span>de {formatPrice(forecast)} previstos</span>}
      </p>
      <ul className={styles.legend} aria-hidden="true">
        <li className={styles.done}>Atendido</li>
        <li className={styles.now}>Agora</li>
        <li>Por vir</li>
      </ul>
      <div className={styles.stubs} aria-hidden="true">
        {appointments.map((item) => (
          <span key={item.id} className={styles[visitState(item)]} />
        ))}
      </div>
      <p className={styles.count}>{describeDay(appointments)}</p>
    </section>
  );
}

/** A fila mais próxima de hoje. É um atalho: sem fila, ou sem resposta, não aparece. */
function NextQueue({ barberId, day }) {
  const load = useCallback(async () => {
    const slots = await getWaitlistSlots(barberId, day);
    const slot = slots.find(({ time }) => !isPast(day, time));
    if (!slot) return null;
    const queue = await getSlotQueue(barberId, day, toTime(slot.time));
    return { time: slot.time, names: queue.entries.map((entry) => entry.user_name) };
  }, [barberId, day]);
  const { data } = useAsync(load);
  if (!data) return null;

  return (
    <section className={styles.queue}>
      <h2>Fila das {formatTime(data.time)}</h2>
      <ol>
        {data.names.slice(0, 3).map((name, index) => (
          <li key={index}>{name}</li>
        ))}
      </ol>
      <Link to={`/waitlist?date=${day}`}>Organizar a fila</Link>
    </section>
  );
}

export default function Today() {
  const { id } = getStoredUser();
  const { day, time } = useNow();
  const wide = useWide();
  const [openId, setOpenId] = useState(null);

  const load = useCallback(async () => {
    const [dashboard, schedule, blocks, hours] = await Promise.all([
      getBarberDashboard(id),
      getBarberSchedule(id, day),
      getBlocks(id),
      getWorkingHours(id),
    ]);
    return {
      statistics: dashboard.appointments.statistics,
      appointments: mergeDay(schedule, dashboard, day),
      blocks,
      hours,
    };
  }, [id, day]);
  const state = useAsync(load);

  return (
    <>
      <PageHeader hidden title="Hoje" />
      <AsyncView state={state}>
        {({ statistics, appointments, blocks, hours }) => {
          const items = mergeFree(buildDay({ date: day, hours, blocks, appointments }));
          const inState = (wanted) => appointments.filter((item) => visitState(item) === wanted);
          const [chair = inState('next')[0]] = inState('now');
          const gap = items.find(({ kind }) => kind === 'free');
          const late = inState('late');
          const opened = appointments.find((item) => item.id === openId);

          return (
            <div className={styles.today}>
              <div className={styles.top}>
                <div className={styles.clock}>
                  <p>{formatLongDay(day)}</p>
                  <strong>{time}</strong>
                </div>
                <section className={styles.place}>
                  {chair && <h2>{visitState(chair) === 'now' ? 'Na sua cadeira' : 'Próximo cliente'}</h2>}
                  <div className={styles.pair}>
                    {chair && (
                      <Chair
                        appointment={chair}
                        wide={wide}
                        onChange={state.reload}
                        onOpen={() => setOpenId(chair.id)}
                      />
                    )}
                    {!chair && appointments.length === 0 && (
                      <EmptyState title="Nenhum cliente marcado para hoje">
                        Os horários marcados pelos clientes aparecem aqui assim que entram.
                      </EmptyState>
                    )}
                    {gap && <FreeTime gap={gap} day={day} wide={wide} />}
                  </div>
                </section>
              </div>

              {wide && items.length > 0 && (
                <section>
                  <div className={styles.line}>
                    <h2>Seu rolo de hoje</h2>
                    <span>{describeDay(appointments)}</span>
                  </div>
                  <Roll
                    items={items.filter(({ kind }) => kind !== 'past')}
                    day={day}
                    onOpen={(item) => setOpenId(item.id)}
                  />
                </section>
              )}

              {!wide && late.length > 0 && (
                <section>
                  <h2>Falta concluir</h2>
                  <ul className={styles.pending}>
                    {late.map((item) => (
                      <li key={item.id}>
                        <button type="button" className={styles.chair} onClick={() => setOpenId(item.id)}>
                          <span>
                            <strong>{item.user_name}</strong>
                            <span>{priceOf(item)}</span>
                          </span>
                          <strong>{formatTime(item.time)}</strong>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <div className={styles.bottom}>
                <Revenue statistics={statistics} appointments={appointments} />
                {wide && <NextQueue barberId={id} day={day} />}
              </div>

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
