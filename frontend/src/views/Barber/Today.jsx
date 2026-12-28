import { useCallback, useState } from 'react';
import { FiPhone } from 'react-icons/fi';
import { CompleteButton } from '../../components/AppointmentActions/AppointmentActions';
import AppointmentDialog from '../../components/AppointmentDialog';
import Clock from '../../components/Clock';
import NextQueue from '../../components/NextQueue/NextQueue';
import PageHeader from '../../components/PageHeader';
import Roll from '../../components/Roll/Roll';
import { FreeSeat, VisitRow, priceOf, untilOf } from '../../components/Seat/Seat';
import Button from '../../components/ui/Button';
import { AsyncView, EmptyState } from '../../components/ui/States';
import Ticket from '../../components/ui/Ticket';
import VisitStubs, { StubLegend } from '../../components/VisitStubs/VisitStubs';
import useAsync from '../../hooks/useAsync';
import useNow from '../../hooks/useNow';
import useWide from '../../hooks/useWide';
import { getBarberSchedule } from '../../services/appointmentService';
import { getBlocks, getWorkingHours } from '../../services/availabilityService';
import { getBarberDashboard } from '../../services/barberService';
import { getNextQueue } from '../../services/waitlistService';
import { formatTime } from '../../utils/dateUtils';
import { formatPrice } from '../../utils/format';
import { buildDay, describeDay, firstGap, mergeDay, mergeFree, visitState } from '../../utils/schedule';
import { getStoredUser } from '../../utils/session';
import styles from './Today.module.css';

/** Quem está na cadeira ou, com ela vazia, quem vem a seguir. */
function Chair({ appointment, wide, onChange, onOpen }) {
  const seated = visitState(appointment) === 'now';
  const { user_name: name, user_phone: phone } = appointment;
  const time = formatTime(appointment.time);

  if (!wide) {
    return (
      <>
        <VisitRow appointment={appointment} detail={priceOf(appointment)} onOpen={onOpen} />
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
      <StubLegend />
      <VisitStubs appointments={appointments} />
      <p className={styles.count}>{describeDay(appointments)}</p>
    </section>
  );
}

/** A fila é um atalho: sem fila, ou sem resposta, não aparece. */
function Queue({ barberId, day }) {
  const load = useCallback(() => getNextQueue([{ id: barberId }], day), [barberId, day]);
  const { data } = useAsync(load);
  return data && <NextQueue time={data.time} entries={data.entries} to={`/waitlist?date=${day}`} />;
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
      appointments: mergeDay(schedule, dashboard.appointments.today || [], day),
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
          const gap = firstGap(items);
          const late = inState('late');
          const opened = appointments.find((item) => item.id === openId);

          return (
            <div className={styles.today}>
              <div className={styles.top}>
                <Clock day={day} time={time} />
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
                    {gap && <FreeSeat gap={gap} to={bookingAt(day, gap)} wide={wide} />}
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
                    bookingAt={(item) => bookingAt(day, item)}
                    note={(item, warning) => warning || item.service_name}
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
                        <VisitRow
                          appointment={item}
                          detail={priceOf(item)}
                          showEnd={false}
                          onOpen={() => setOpenId(item.id)}
                        />
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <div className={styles.bottom}>
                <Revenue statistics={statistics} appointments={appointments} />
                {wide && <Queue barberId={id} day={day} />}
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
