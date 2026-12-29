import { useCallback, useState } from 'react';
import { useParams } from 'react-router-dom';
import PageHeader from '../../components/PageHeader';
import Stat, { StatRow } from '../../components/Stat/Stat';
import Avatar from '../../components/ui/Avatar';
import Button from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/Modal';
import Notice from '../../components/ui/Notice';
import { AsyncView } from '../../components/ui/States';
import { useToast } from '../../components/ui/toastContext';
import useAsync from '../../hooks/useAsync';
import useWide from '../../hooks/useWide';
import { deactivateBarber, fetchTeamMember } from '../../services/adminService';
import { formatRelativeDay, formatTime } from '../../utils/dateUtils';
import { formatPhone, formatPrice, plural } from '../../utils/format';
import RevenueChart from './RevenueChart';
import styles from './TeamMember.module.css';

const BACK = { to: '/team', label: 'Equipe' };
const NEXT_CLIENTS = 5;

export default function TeamMember() {
  const { id } = useParams();
  const toast = useToast();
  const wide = useWide();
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

  // O banco manda 0 ou 1, e o React escreveria o 0 na tela.
  const active = Boolean(barber.active);
  const deactivate = active && (
    <Button full={!wide} variant="danger" onClick={() => setConfirming(true)}>
      Desativar barbeiro
    </Button>
  );

  return (
    <>
      <PageHeader
        title={barber.name}
        back={BACK}
        media={<Avatar name={barber.name} photoUrl={barber.photoUrl} size={wide ? 112 : 84} />}
        description={
          <span className={styles.contacts}>
            <a href={`mailto:${barber.email}`}>{barber.email}</a>
            {barber.phone && <a href={`tel:${barber.phone}`}>{formatPhone(barber.phone)}</a>}
          </span>
        }
        actions={
          <>
            <Button variant="secondary" to={`/agenda?barber=${id}`}>
              Ver agenda
            </Button>
            {active && (
              <Button variant="secondary" to={`/waitlist?barber=${id}`}>
                Ver fila
              </Button>
            )}
            {wide && deactivate}
          </>
        }
      />
      <div className={styles.sections}>
        {!active && (
          <Notice>Barbeiro inativo: não aparece para os clientes e não recebe agendamentos.</Notice>
        )}
        <StatRow>
          <Stat label="concluídos" value={statistics.completedAppointments} />
          <Stat label="marcados" value={statistics.confirmedAppointments} />
          <Stat label="cancelados" value={statistics.cancelledAppointments} />
          <Stat label="faturado" value={formatPrice(statistics.totalRevenue)} />
        </StatRow>

        <div className={schedule.length > 0 ? styles.columns : undefined}>
          <RevenueChart revenueByDate={chartData.revenueByDate} cutsByDate={chartData.cutsByDate} />
          {schedule.length > 0 && (
            <section>
              <h2>Próximos clientes</h2>
              <ol className={styles.schedule}>
                {schedule.slice(0, NEXT_CLIENTS).map((item) => (
                  <li key={item.id}>
                    <strong>{formatTime(item.time)}</strong>
                    <div>
                      <h3>{item.userName}</h3>
                      <p>
                        {formatRelativeDay(item.date)}, {item.serviceName}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>
        {!wide && deactivate}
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
            confirmar{schedule.length > 0 && `: há ${plural(schedule.length, 'horário marcado', 'horários marcados')}`}.
            Ainda não é possível reativar por aqui.
          </p>
        </ConfirmDialog>
      )}
    </>
  );
}
