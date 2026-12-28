import { Suspense, useCallback, useState } from 'react';
import { FiBell, FiPlus, FiUser } from 'react-icons/fi';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import useAsync from '../../hooks/useAsync';
import { logout } from '../../services/authService';
import { getUnreadCount } from '../../services/notificationService';
import { getWaitlistSlots } from '../../services/waitlistService';
import { todayISO } from '../../utils/dateUtils';
import { firstName } from '../../utils/format';
import { getStoredUser } from '../../utils/session';
import Brand from '../Brand';
import NotificationPanel from '../NotificationPanel/NotificationPanel';
import { Loading } from '../ui/States';
import { useToast } from '../ui/toastContext';
import { NAVIGATION, getHomeRoute } from './navigation';
import styles from './AppShell.module.css';

function BellButton({ unread, onClick }) {
  const label = unread ? `Notificações, ${unread} não lidas` : 'Notificações';
  return (
    <button type="button" className={styles.icon} aria-label={label} title={label} onClick={onClick}>
      <FiBell size={24} aria-hidden="true" />
      {unread > 0 && <span className={styles.count} aria-hidden="true">{unread > 9 ? '9+' : unread}</span>}
    </button>
  );
}

/** Quantas pessoas esperam vaga hoje com este barbeiro. */
async function countWaiting(barberId) {
  const slots = await getWaitlistSlots(barberId, todayISO());
  return slots.reduce((total, slot) => total + Number(slot.waiting_count), 0);
}

export default function AppShell() {
  const navigate = useNavigate();
  const toast = useToast();
  const { pathname } = useLocation();
  const [panelOpen, setPanelOpen] = useState(false);
  const user = getStoredUser();

  // Trocar de página é o momento de conferir se chegou aviso novo.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const loadUnread = useCallback(() => getUnreadCount(), [pathname]);
  const unread = useAsync(loadUnread);

  const barberId = user?.role === 'barber' ? user.id : null;
  const loadWaiting = useCallback(
    () => (barberId ? countWaiting(barberId) : 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [barberId, pathname],
  );
  const waiting = useAsync(loadWaiting);

  // A sessão terminou: App leva ao login.
  if (!user) return null;

  const { items, action } = NAVIGATION[user.role];
  // Agendar é um caminho só de ida: no celular a tela inteira fica para as escolhas.
  const focused = pathname === action.to;

  async function handleLogout() {
    try {
      await logout();
      navigate('/', { replace: true });
    } catch (error) {
      toast(`Você ainda não saiu. ${error.message}`, 'danger');
    }
  }

  return (
    <div className={focused ? `${styles.shell} ${styles.focused}` : styles.shell}>
      <a className={styles.skip} href="#conteudo">
        Ir para o conteúdo
      </a>

      <header className={styles.topbar}>
        <NavLink className={styles.brand} to={getHomeRoute(user.role)} aria-label="Barber Pro, início">
          <Brand />
        </NavLink>

        <nav className={styles.nav} aria-label="Principal">
          {items.map(({ to, label, wideOnly }) => (
            <NavLink key={to} className={wideOnly ? `${styles.tab} ${styles.wideOnly}` : styles.tab} to={to}>
              {label}
              {to === '/waitlist' && waiting.data > 0 && (
                <span className={styles.badge}>
                  {waiting.data}
                  <span className="visually-hidden"> esperando hoje</span>
                </span>
              )}
            </NavLink>
          ))}
          <NavLink className={styles.action} to={action.to}>
            <FiPlus size={20} strokeWidth={3} aria-hidden="true" />
            <span>
              Agendar<span className={styles.what}> {action.what}</span>
            </span>
          </NavLink>
        </nav>

        <div className={styles.account}>
          <BellButton unread={unread.data} onClick={() => setPanelOpen(true)} />
          <NavLink className={styles.icon} to="/profile" aria-label="Perfil" title="Perfil">
            <FiUser size={24} aria-hidden="true" />
            <span className={styles.name}>{firstName(user.name)}</span>
          </NavLink>
        </div>
      </header>

      <main id="conteudo" className={styles.content} tabIndex={-1}>
        <Suspense fallback={<Loading />}>
          <Outlet context={{ onLogout: handleLogout }} />
        </Suspense>
      </main>

      {panelOpen && (
        <NotificationPanel
          canAnswerOffers={user.role === 'client'}
          onChange={unread.reload}
          onClose={() => setPanelOpen(false)}
        />
      )}
    </div>
  );
}
