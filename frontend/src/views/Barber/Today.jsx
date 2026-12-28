import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { FiPhone } from 'react-icons/fi';
import PageHeader from '../../components/PageHeader';
import AppointmentActions from '../../components/AppointmentActions/AppointmentActions';
import Stat, { StatRow } from '../../components/Stat/Stat';
import Button from '../../components/ui/Button';
import { AsyncView, EmptyState } from '../../components/ui/States';
import StatusBadge from '../../components/ui/StatusBadge';
import useAsync from '../../hooks/useAsync';
import { getBarberSchedule } from '../../services/appointmentService';
import { getBarberDashboard } from '../../services/barberService';
import { formatLongDay, isPast, parseMoment, todayISO, toTime } from '../../utils/dateUtils';
import { formatMoney, formatPhone } from '../../utils/format';
import { mergeDay } from '../../utils/schedule';
import { getStoredUser } from '../../utils/session';
import styles from './Barber.module.css';

const isOpen = ({ status }) => status === 'pending' || status === 'confirmed';

/** Ainda não terminou: o fim é o início mais a duração do serviço. */
function isCurrentOrNext(appointment) {
  const end = parseMoment(appointment.date, appointment.time);
  end.setMinutes(end.getMinutes() + (appointment.service_duration || 30));
  return isOpen(appointment) && end > new Date();
}

/** Usa os totais do servidor. O valor só aparece com o rótulo do que ele é de fato. */
function readTotals(dashboard, appointments) {
  const { statistics } = dashboard.appointments;
  return {
    count: appointments.length,
    remaining:
      statistics.remainingToday ??
      appointments.filter((item) => isOpen(item) && !isPast(item.date, item.time)).length,
    forecast: statistics.forecastToday ?? statistics.dailyProfit,
    billed: statistics.billedToday,
  };
}

function NextClient({ appointment, onChange }) {
  const started = isPast(appointment.date, appointment.time);
  return (
    <section className={styles.next}>
      <h2>{started ? 'Em atendimento' : 'Próximo cliente'}</h2>
      <p className={styles.nextTime}>{toTime(appointment.time)}</p>
      <p className={styles.nextName}>{appointment.user_name}</p>
      <p>
        {appointment.service_name}, {formatMoney(appointment.price)}
      </p>
      {appointment.user_phone && (
        <a className={styles.phone} href={`tel:${appointment.user_phone}`}>
          <FiPhone size={20} aria-hidden="true" />
          {formatPhone(appointment.user_phone)}
        </a>
      )}
      <AppointmentActions appointment={appointment} onChange={onChange} />
    </section>
  );
}

export default function Today() {
  const { id } = getStoredUser();
  const today = todayISO();
  const load = useCallback(async () => {
    const [dashboard, schedule] = await Promise.all([
      getBarberDashboard(id),
      getBarberSchedule(id, today),
    ]);
    const appointments = mergeDay(schedule, dashboard, today);
    return { totals: readTotals(dashboard, appointments), appointments };
  }, [id, today]);
  const state = useAsync(load);

  return (
    <>
      <PageHeader
        title="Hoje"
        description={formatLongDay(today)}
        actions={
          <Button variant="secondary" to="/agenda">
            Ver agenda completa
          </Button>
        }
      />
      <AsyncView state={state}>
        {({ totals, appointments }) => {
          const next = appointments.find(isCurrentOrNext);
          const others = appointments.filter((item) => item !== next);
          return (
            <div className={styles.today}>
              <StatRow>
                <Stat label="Atendimentos" value={totals.count} />
                <Stat label="Restantes" value={totals.remaining} />
                <Stat label="Previsto" value={formatMoney(totals.forecast)} />
                {totals.billed !== undefined && (
                  <Stat label="Faturado" value={formatMoney(totals.billed)} />
                )}
              </StatRow>

              {appointments.length === 0 && (
                <EmptyState
                  title="Nenhum cliente marcado para hoje"
                  action={<Button to="/bookings/new">Agendar cliente</Button>}
                >
                  Os horários marcados pelos clientes aparecem aqui assim que entram.
                </EmptyState>
              )}
              {next && <NextClient appointment={next} onChange={state.reload} />}
              {others.length > 0 && (
                <section>
                  <h2>{next ? 'Outros horários do dia' : 'Horários do dia'}</h2>
                  <ul className={styles.dayList}>
                    {others.map((item) => (
                      <li key={item.id}>
                        <strong className={styles.time}>{toTime(item.time)}</strong>
                        <div className={styles.client}>
                          <h3>{item.user_name}</h3>
                          <p>{item.service_name}</p>
                        </div>
                        <StatusBadge status={item.status} />
                        {isOpen(item) && isPast(item.date, item.time) && (
                          <div className={styles.lineActions}>
                            <AppointmentActions appointment={item} onChange={state.reload} compact />
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              <Link className={styles.link} to="/waitlist">
                Ver fila de espera
              </Link>
            </div>
          );
        }}
      </AsyncView>
    </>
  );
}
