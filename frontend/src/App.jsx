import { Suspense, lazy, useEffect } from 'react';
import {
  BrowserRouter,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import AppShell from './components/AppShell/AppShell';
import { getHomeRoute } from './components/AppShell/navigation';
import SessionCheck from './components/SessionCheck';
import { LoadError, Loading } from './components/ui/States';
import ToastProvider from './components/ui/Toast';
import { useSessionCheck } from './hooks/sessionCheck';
import { SESSION_EXPIRED_EVENT, getStoredUser } from './utils/session';
import Login from './views/Public/Login';
import Welcome from './views/Public/Welcome';

const Register = lazy(() => import('./views/Public/Register'));
const RecoverPassword = lazy(() => import('./views/Public/RecoverPassword'));
const ResetPassword = lazy(() => import('./views/Public/ResetPassword'));
const ConfirmEmail = lazy(() => import('./views/Public/ConfirmEmail'));
const Privacy = lazy(() => import('./views/Public/Privacy'));
const Profile = lazy(() => import('./views/Profile/Profile'));
const Home = lazy(() => import('./views/Client/Home'));
const Booking = lazy(() => import('./views/Client/Booking'));
const Appointments = lazy(() => import('./views/Client/Appointments'));
const Today = lazy(() => import('./views/Barber/Today'));
const Agenda = lazy(() => import('./views/Barber/Agenda'));
const Waitlist = lazy(() => import('./views/Barber/Waitlist'));
const ManualBooking = lazy(() => import('./views/Barber/ManualBooking'));
const Summary = lazy(() => import('./views/Chief/Summary'));
const Team = lazy(() => import('./views/Chief/Team'));
const TeamMember = lazy(() => import('./views/Chief/TeamMember'));
const BarberCreate = lazy(() => import('./views/Chief/BarberCreate'));

/** Endereços da versão anterior, para favoritos e links já enviados. */
const OLD_ROUTES = {
  '/barber-dashboard': '/today',
  '/dashboard-chief': '/summary',
  '/dashboard-barbeiro': '/team',
  '/barber-chief': '/agenda',
  '/barber-waitlist': '/waitlist',
  '/barber-manual': '/bookings/new',
  '/barber-create': '/team/new',
};

/** Só organiza a navegação. Quem autoriza cada ação é a API. */
function RequireRole({ roles }) {
  const check = useSessionCheck();
  const user = getStoredUser();
  if (!user && check.loading) return <Loading />;
  if (!user && check.error) return <LoadError error={check.error} onRetry={check.reload} />;
  if (!user) return <Navigate to="/login" replace />;
  if (!roles.includes(user.role)) return <Navigate to={getHomeRoute(user.role)} replace />;
  return <Outlet />;
}

/** Não espera a conferência da sessão: a página aparece e só sai se a pessoa já estiver logada. */
function PublicOnly() {
  useSessionCheck();
  const user = getStoredUser();
  return user ? <Navigate to={getHomeRoute(user.role)} replace /> : <Outlet />;
}

function SessionWatcher() {
  const navigate = useNavigate();
  useEffect(() => {
    const goToLogin = () => navigate('/login', { replace: true });
    window.addEventListener(SESSION_EXPIRED_EVENT, goToLogin);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, goToLogin);
  }, [navigate]);
  return null;
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export function AppRoutes() {
  return (
    <ToastProvider>
      <SessionCheck>
        <SessionWatcher />
        <ScrollToTop />
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route element={<PublicOnly />}>
              <Route path="/" element={<Welcome />} />
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/recover" element={<RecoverPassword />} />
            </Route>
            <Route path="/reset-password/:token?" element={<ResetPassword />} />
            <Route path="/confirm-email/:token" element={<ConfirmEmail />} />
            <Route path="/privacidade" element={<Privacy />} />

            <Route element={<RequireRole roles={['client', 'barber', 'admin']} />}>
              <Route element={<AppShell />}>
                <Route path="/profile" element={<Profile />} />

                <Route element={<RequireRole roles={['client']} />}>
                  <Route path="/home" element={<Home />} />
                  <Route path="/booking" element={<Booking />} />
                  <Route path="/appointments" element={<Appointments />} />
                </Route>

                <Route element={<RequireRole roles={['barber']} />}>
                  <Route path="/today" element={<Today />} />
                </Route>

                <Route element={<RequireRole roles={['barber', 'admin']} />}>
                  <Route path="/agenda" element={<Agenda />} />
                  <Route path="/waitlist" element={<Waitlist />} />
                  <Route path="/bookings/new" element={<ManualBooking />} />
                </Route>

                <Route element={<RequireRole roles={['admin']} />}>
                  <Route path="/summary" element={<Summary />} />
                  <Route path="/team" element={<Team />} />
                  <Route path="/team/new" element={<BarberCreate />} />
                  <Route path="/team/:id" element={<TeamMember />} />
                </Route>
              </Route>
            </Route>

            {Object.entries(OLD_ROUTES).map(([from, to]) => (
              <Route key={from} path={from} element={<Navigate to={to} replace />} />
            ))}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </SessionCheck>
    </ToastProvider>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}
