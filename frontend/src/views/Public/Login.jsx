import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { getHomeRoute } from '../../components/AppShell/navigation';
import Button from '../../components/ui/Button';
import { CheckboxField, PasswordField, TextField } from '../../components/ui/Field';
import Notice from '../../components/ui/Notice';
import useSubmit from '../../hooks/useSubmit';
import { login } from '../../services/authService';
import { hasSessionExpired, saveSession } from '../../utils/session';
import AuthLayout from './AuthLayout';
import styles from './Public.module.css';

export default function Login() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const [email, setEmail] = useState(state?.email || '');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(false);

  const notice = state?.notice || (hasSessionExpired() && 'Sua sessão terminou. Entre de novo.');

  const { submit, pending, error } = useSubmit(async () => {
    const { token, user } = await login({ email: email.trim(), password, remember });
    saveSession({ token, user, remember });
    navigate(getHomeRoute(String(user.role).toLowerCase()), { replace: true });
  });

  return (
    <AuthLayout
      title="Entrar"
      footer={
        <>
          Ainda não tem conta? <Link to="/register">Criar conta</Link>
        </>
      }
    >
      <form
        className={styles.form}
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        {notice && !error && <Notice tone={state?.tone || 'info'}>{notice}</Notice>}
        {error && <Notice tone="danger">{error}</Notice>}
        <TextField
          label="E-mail"
          type="email"
          name="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <PasswordField
          label="Senha"
          name="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        <div className={styles.formRow}>
          <CheckboxField
            label={
              <>
                Manter conectado<span className={styles.extra}> neste aparelho</span>
              </>
            }
            checked={remember}
            onChange={(event) => setRemember(event.target.checked)}
          />
          <Link to="/recover">Esqueci a senha</Link>
        </div>
        <Button type="submit" full pending={pending}>
          Entrar
        </Button>
      </form>
    </AuthLayout>
  );
}
