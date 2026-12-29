import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import Brand from '../../components/Brand';
import { TicketTime } from '../../components/ui/Ticket';
import useNow from '../../hooks/useNow';
import { formatLongDay } from '../../utils/dateUtils';
import styles from './Public.module.css';

/** Estrutura das telas de conta: formulário e, no computador, o canhoto com o dia e a hora. */
export default function AuthLayout({ title, description, children, footer }) {
  const { day, time } = useNow();

  useEffect(() => {
    document.title = `${title} | Barber Pro`;
  }, [title]);

  return (
    <div className={styles.auth}>
      <div className={styles.authTicket}>
        <div className={styles.panel}>
          <header className={styles.bar}>
            <Link to="/" aria-label="Barber Pro, início">
              <Brand />
            </Link>
          </header>
          <main className={styles.formArea}>
            <h1>{title}</h1>
            {description && <p className={styles.lead}>{description}</p>}
            {children}
            {footer && <div className={styles.footer}>{footer}</div>}
          </main>
        </div>
        <aside className={styles.today}>
          <strong>{formatLongDay(day)}</strong>
          <TicketTime max={176}>{time}</TicketTime>
          <p>Seu horário fica guardado aqui. É só chegar na hora e sentar.</p>
        </aside>
      </div>
    </div>
  );
}
