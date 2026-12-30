import { FiPlus } from 'react-icons/fi';
import { Link } from 'react-router-dom';
import AppointmentCard from '../../components/AppointmentCard/AppointmentCard';
import PageHeader from '../../components/PageHeader';
import WaitlistOffer from '../../components/WaitlistOffer/WaitlistOffer';
import Button from '../../components/ui/Button';
import { AsyncView, EmptyState } from '../../components/ui/States';
import useWide from '../../hooks/useWide';
import { formatPlainDay, formatTicketDay, formatTime } from '../../utils/dateUtils';
import { firstName, formatPrice } from '../../utils/format';
import { getStoredUser } from '../../utils/session';
import WaitlistEntries from './WaitlistEntries';
import styles from './Client.module.css';
import useMyAppointments from './useMyAppointments';

/** Versão curta do próximo horário: no celular, a vaga aberta é o que pede atenção. */
function NextInShort({ appointment }) {
  return (
    <Link className={styles.short} to="/appointments">
      <strong>{formatTime(appointment.time)}</strong>
      <span>
        <span className={styles.shortDay}>{formatTicketDay(appointment.date)}</span>
        {appointment.service_name} com {firstName(appointment.barber_name)}
      </span>
    </Link>
  );
}

function LastVisit({ appointment, prominent }) {
  const barber = firstName(appointment.barber_name);
  const repeat = `/booking?service=${appointment.service_ids.join(',')}&barber=${appointment.barber_id}`;
  return (
    <section>
      <h2>Seu último corte</h2>
      <div className={prominent ? `${styles.last} ${styles.prominent}` : styles.last}>
        <div>
          <h3>
            {appointment.service_name} com {barber}
          </h3>
          <p>
            {formatPlainDay(appointment.date)}, {formatPrice(appointment.price)}
          </p>
        </div>
        {prominent ? (
          <Button full variant="secondary" to={repeat}>
            Repetir com {barber}
          </Button>
        ) : (
          <Button variant="link" to={repeat}>
            Repetir
          </Button>
        )}
      </div>
    </section>
  );
}

export default function Home() {
  const user = getStoredUser();
  const wide = useWide();
  const state = useMyAppointments();

  return (
    <div className={styles.home}>
      <PageHeader title={`Olá, ${firstName(user?.name)}`} />
      <AsyncView state={state}>
        {({ upcoming, history, waitlist }) => {
          const [next, ...others] = upcoming;
          const last = history.find((item) => item.status === 'completed');
          const offers = waitlist.filter((entry) => entry.status === 'notified');
          const extras = (
            <>
              <WaitlistEntries entries={waitlist} onChange={state.reload} />
              {last && <LastVisit appointment={last} prominent={!next} />}
            </>
          );

          return (
            <div className={styles.board}>
              {offers.length > 0 && (
                <div className={styles.aside}>
                  <h2 className={styles.asideTitle}>Aviso</h2>
                  {offers.map((entry) => (
                    <WaitlistOffer key={entry.id} entry={entry} onAnswered={state.reload} />
                  ))}
                </div>
              )}

              <div className={styles.lead}>
                <section>
                  {next && <h2>Seu próximo horário</h2>}
                  {!next && (
                    <EmptyState
                      title="Você não tem horário marcado"
                      action={
                        <Button full icon={FiPlus} to="/booking">
                          Agendar horário
                        </Button>
                      }
                    >
                      Leva menos de um minuto: serviço, barbeiro e hora.
                    </EmptyState>
                  )}
                  {next && offers.length > 0 && !wide && <NextInShort appointment={next} />}
                  {next && (offers.length === 0 || wide) && (
                    <AppointmentCard appointment={next} featured onChange={state.reload} />
                  )}
                  {others.length > 0 && (
                    <Link className={styles.more} to="/appointments">
                      {others.length === 1 ? 'Ver mais 1 horário' : `Ver mais ${others.length} horários`}
                    </Link>
                  )}
                </section>
                {offers.length > 0 && <div className={styles.pair}>{extras}</div>}
              </div>

              {offers.length === 0 && <div className={styles.aside}>{extras}</div>}
            </div>
          );
        }}
      </AsyncView>
    </div>
  );
}
