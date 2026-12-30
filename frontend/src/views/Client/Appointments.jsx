import { useState } from 'react';
import { FiPlus } from 'react-icons/fi';
import AppointmentCard from '../../components/AppointmentCard/AppointmentCard';
import PageHeader from '../../components/PageHeader';
import Button from '../../components/ui/Button';
import LoadMore from '../../components/ui/LoadMore';
import { ConfirmDialog } from '../../components/ui/Modal';
import { AsyncView, EmptyState } from '../../components/ui/States';
import StatusBadge from '../../components/ui/StatusBadge';
import Tabs from '../../components/ui/Tabs';
import { useToast } from '../../components/ui/toastContext';
import useWide from '../../hooks/useWide';
import { hideFromHistory } from '../../services/appointmentService';
import { formatPlainDay, formatTime } from '../../utils/dateUtils';
import { firstName, formatPrice } from '../../utils/format';
import WaitlistEntries from './WaitlistEntries';
import styles from './Client.module.css';
import useMyAppointments from './useMyAppointments';

const TABS = [
  { value: 'upcoming', label: 'Próximos' },
  { value: 'history', label: 'Histórico' },
];

const canHide = ({ status }) => status === 'completed' || status === 'cancelled';

function Upcoming({ appointments, waitlist, onChange }) {
  return (
    <div className={styles.sections}>
      {appointments.length === 0 ? (
        <EmptyState
          title="Nenhum horário marcado"
          action={
            <Button full icon={FiPlus} to="/booking">
              Agendar horário
            </Button>
          }
        >
          Quando você marcar, o horário aparece aqui, com a opção de cancelar.
        </EmptyState>
      ) : (
        <section className={styles.stack}>
          <h2 className="visually-hidden">Próximos horários</h2>
          {appointments.map((item) => (
            <AppointmentCard key={item.id} appointment={item} onChange={onChange} />
          ))}
        </section>
      )}
      <WaitlistEntries entries={waitlist} onChange={onChange} />
    </div>
  );
}

function History({ appointments, list, wide, onChange }) {
  const toast = useToast();
  const [hiding, setHiding] = useState(null);

  if (appointments.length === 0) {
    return <EmptyState title="Nada no histórico">Seus atendimentos passados aparecem aqui.</EmptyState>;
  }

  return (
    <>
      <ul className={styles.history}>
        {appointments.map((item) => (
          <li key={item.id} className={styles.past}>
            <div className={styles.pastText}>
              <h3>
                {item.service_name} com {firstName(item.barber_name)}
              </h3>
              <p>
                {formatPlainDay(item.date)} às {formatTime(item.time)}, {formatPrice(item.price)}
              </p>
            </div>
            <StatusBadge status={item.status} />
            <div className={styles.pastActions}>
              <Button
                variant={wide ? 'secondary' : 'link'}
                to={`/booking?service=${item.service_ids.join(',')}&barber=${item.barber_id}`}
              >
                Agendar de novo
              </Button>
              {canHide(item) && (
                <Button variant="subtle" aria-label="Remover do histórico" onClick={() => setHiding(item)}>
                  Remover
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
      <LoadMore list={list} />
      {hiding && (
        <ConfirmDialog
          title="Remover do histórico?"
          confirmLabel="Remover"
          onClose={() => setHiding(null)}
          onConfirm={async () => {
            await hideFromHistory(hiding.id);
            setHiding(null);
            toast('Removido do seu histórico.');
            onChange();
          }}
        >
          <p>O registro só deixa de aparecer para você. A barbearia continua com ele.</p>
        </ConfirmDialog>
      )}
    </>
  );
}

/** No computador os dois períodos cabem lado a lado; no celular, um por aba. */
export default function Appointments() {
  const wide = useWide();
  const [tab, setTab] = useState('upcoming');
  const state = useMyAppointments();

  return (
    <>
      <PageHeader title="Meus horários" />
      {!wide && <Tabs label="Período" options={TABS} value={tab} onChange={setTab} />}
      <AsyncView state={state}>
        {({ upcoming, history, waitlist }) => (
          <div className={styles.periods}>
            {(wide || tab === 'upcoming') && (
              <section>
                {wide && <h2>Próximos</h2>}
                <Upcoming appointments={upcoming} waitlist={waitlist} onChange={state.reload} />
              </section>
            )}
            {(wide || tab === 'history') && (
              <section>
                {wide && <h2>Histórico</h2>}
                <History appointments={history} list={state.list} wide={wide} onChange={state.reload} />
              </section>
            )}
          </div>
        )}
      </AsyncView>
    </>
  );
}
