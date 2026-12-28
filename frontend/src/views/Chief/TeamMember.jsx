import { useCallback, useState } from 'react';
import { FiMail, FiPhone } from 'react-icons/fi';
import { useParams } from 'react-router-dom';
import PageHeader from '../../components/PageHeader';
import Stat, { StatRow } from '../../components/Stat/Stat';
import Button from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/Modal';
import Notice from '../../components/ui/Notice';
import { AsyncView } from '../../components/ui/States';
import StatusBadge from '../../components/ui/StatusBadge';
import { useToast } from '../../components/ui/toastContext';
import useAsync from '../../hooks/useAsync';
import { deactivateBarber, fetchTeamMember } from '../../services/adminService';
import { formatRelativeDay, toTime } from '../../utils/dateUtils';
import { formatMoney, formatPhone } from '../../utils/format';
import RevenueChart from './RevenueChart';
import styles from './Chief.module.css';

const BACK = { to: '/team', label: 'Equipe' };

export default function TeamMember() {
  const { id } = useParams();
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);
  const load = useCallback(() => fetchTeamMember(id), [id]);
  const state = useAsync(load);

  if (!state.data) {
    return (
      <>
        <PageHeader title="Barbeiro" back={BACK} />
        <AsyncView state={state}>{() => null}</AsyncView>
      </>
    );
  }

  const { barber, statistics, schedule, chartData } = state.data;

  return (
    <>
      <PageHeader
        title={barber.name}
        back={BACK}
        actions={
          <>
            <Button variant="secondary" to={`/agenda?barber=${id}`}>
              Ver agenda
            </Button>
            <Button variant="secondary" to={`/waitlist?barber=${id}`}>
              Ver fila
            </Button>
          </>
        }
      />
      <div className={styles.sections}>
        {!barber.active && (
          <Notice>Barbeiro inativo: não aparece para os clientes e não recebe agendamentos.</Notice>
        )}
        <div className={styles.contacts}>
          <a href={`mailto:${barber.email}`}>
            <FiMail size={20} aria-hidden="true" />
            {barber.email}
          </a>
          {barber.phone && (
            <a href={`tel:${barber.phone}`}>
              <FiPhone size={20} aria-hidden="true" />
              {formatPhone(barber.phone)}
            </a>
          )}
        </div>

        <StatRow>
          <Stat label="Concluídos" value={statistics.completedAppointments} />
          <Stat label="Marcados" value={statistics.confirmedAppointments} />
          <Stat label="Cancelados" value={statistics.cancelledAppointments} />
          <Stat label="Faturado" value={formatMoney(statistics.totalRevenue)} />
        </StatRow>

        <RevenueChart revenueByDate={chartData.revenueByDate} cutsByDate={chartData.cutsByDate} />

        {schedule.length > 0 && (
          <section>
            <h2>Próximos clientes</h2>
            <ul className={styles.schedule}>
              {schedule.map((item) => (
                <li key={item.id}>
                  <strong>
                    {formatRelativeDay(item.date)}, {toTime(item.time)}
                  </strong>
                  <span>
                    {item.userName}, {item.serviceName}
                  </span>
                  <StatusBadge status={item.status} />
                </li>
              ))}
            </ul>
          </section>
        )}

        {barber.active && (
          <div>
            <Button variant="danger" onClick={() => setConfirming(true)}>
              Desativar barbeiro
            </Button>
          </div>
        )}
      </div>

      {confirming && (
        <ConfirmDialog
          title={`Desativar ${barber.name}?`}
          confirmLabel="Desativar barbeiro"
          destructive
          onClose={() => setConfirming(false)}
          onConfirm={async () => {
            await deactivateBarber(id);
            setConfirming(false);
            toast(`${barber.name} não recebe mais agendamentos.`);
            state.reload();
          }}
        >
          <p>
            Os clientes deixam de ver este barbeiro. Confira os próximos clientes da agenda antes de
            continuar. Ainda não é possível reativar por aqui.
          </p>
        </ConfirmDialog>
      )}
    </>
  );
}
