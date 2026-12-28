import { useCallback } from 'react';
import { FiChevronRight } from 'react-icons/fi';
import { Link } from 'react-router-dom';
import PageHeader from '../../components/PageHeader';
import Stat, { StatRow } from '../../components/Stat/Stat';
import Avatar from '../../components/ui/Avatar';
import Button from '../../components/ui/Button';
import { AsyncView, EmptyState } from '../../components/ui/States';
import useAsync from '../../hooks/useAsync';
import { fetchSummary, fetchTeam } from '../../services/adminService';
import { getAppointmentsByDate } from '../../services/appointmentService';
import { formatLongDay, isPast, todayISO } from '../../utils/dateUtils';
import { formatMoney, plural } from '../../utils/format';
import styles from './Chief.module.css';

const isOpen = ({ status }) => status === 'pending' || status === 'confirmed';

function countAppointments(appointments) {
  return {
    appointments: appointments.length,
    completed: appointments.filter((item) => item.status === 'completed').length,
    remaining: appointments.filter((item) => isOpen(item) && !isPast(item.date, item.time)).length,
  };
}

/** Enquanto o resumo do servidor não existe: só contagens, sem somar valores aqui. */
async function buildFromAppointments(date) {
  const [appointments, team] = await Promise.all([getAppointmentsByDate(date), fetchTeam()]);
  const valid = appointments.filter(({ status }) => status !== 'cancelled' && status !== 'no_show');
  return {
    totals: countAppointments(valid),
    barbers: team
      .filter((barber) => barber.active)
      .map((barber) => ({
        ...barber,
        ...countAppointments(valid.filter((item) => item.barber_id === barber.id)),
      })),
  };
}

async function loadSummary(date) {
  try {
    return await fetchSummary(date);
  } catch (error) {
    if (error.status !== 404) throw error;
    return buildFromAppointments(date);
  }
}

export default function Summary() {
  const today = todayISO();
  const load = useCallback(() => loadSummary(today), [today]);
  const state = useAsync(load);

  return (
    <>
      <PageHeader title="Resumo de hoje" description={formatLongDay(today)} />
      <AsyncView state={state}>
        {({ totals, barbers }) => (
          <div className={styles.sections}>
            <StatRow>
              <Stat label="Atendimentos" value={totals.appointments} />
              <Stat label="Concluídos" value={totals.completed} />
              <Stat label="Restantes" value={totals.remaining} />
              {totals.forecast !== undefined && (
                <Stat label="Previsto" value={formatMoney(totals.forecast)} />
              )}
              {totals.billed !== undefined && (
                <Stat label="Faturado" value={formatMoney(totals.billed)} />
              )}
            </StatRow>
            <section>
              <h2>Por barbeiro</h2>
              {barbers.length === 0 ? (
                <EmptyState
                  title="Nenhum barbeiro na equipe"
                  action={<Button to="/team/new">Cadastrar barbeiro</Button>}
                >
                  Cadastre a equipe para os clientes poderem agendar.
                </EmptyState>
              ) : (
                <ul className={styles.people}>
                  {barbers.map((barber) => (
                    <li key={barber.id}>
                      <Link to={`/agenda?barber=${barber.id}`}>
                        <Avatar name={barber.name} photoUrl={barber.photoUrl} />
                        <span className={styles.person}>
                          <strong>{barber.name}</strong>
                          <span>
                            {barber.appointments === 0
                              ? 'Sem clientes hoje'
                              : `${plural(barber.appointments, 'cliente', 'clientes')}, ${barber.remaining} por vir`}
                          </span>
                        </span>
                        {barber.forecast !== undefined && (
                          <span className={styles.amount}>
                            <span>Previsto {formatMoney(barber.forecast)}</span>
                            <span>Faturado {formatMoney(barber.billed)}</span>
                          </span>
                        )}
                        <FiChevronRight size={20} aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </AsyncView>
    </>
  );
}
