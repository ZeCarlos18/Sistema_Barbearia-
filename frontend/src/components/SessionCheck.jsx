import { FEATURES, isEnabled } from '../config/features';
import { SessionCheckContext } from '../hooks/sessionCheck';
import useAsync from '../hooks/useAsync';
import { restoreSession } from '../services/authService';

function CookieSession({ children }) {
  const check = useAsync(restoreSession);
  return <SessionCheckContext value={check}>{children}</SessionCheckContext>;
}

/** Descobre quem está logado ao abrir o site, quando a sessão fica em cookie (C-08). */
export default function SessionCheck({ children }) {
  return isEnabled(FEATURES.cookieSession) ? <CookieSession>{children}</CookieSession> : children;
}
