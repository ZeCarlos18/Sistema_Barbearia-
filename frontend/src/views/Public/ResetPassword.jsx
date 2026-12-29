import { useCallback, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import Button from '../../components/ui/Button';
import { PasswordField } from '../../components/ui/Field';
import Notice from '../../components/ui/Notice';
import { Loading } from '../../components/ui/States';
import useAsync from '../../hooks/useAsync';
import useSubmit from '../../hooks/useSubmit';
import { resetPassword, validateResetToken } from '../../services/authService';
import { isValidPassword } from '../../utils/passwordPolicy';
import AuthLayout from './AuthLayout';
import styles from './Public.module.css';

/** O link do e-mail chega como /reset-password?token=... ou /reset-password/... */
export default function ResetPassword() {
  const navigate = useNavigate();
  const params = useParams();
  const [searchParams] = useSearchParams();
  const token = params.token || searchParams.get('token') || '';

  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [errors, setErrors] = useState({});

  const checkLink = useCallback(async () => {
    if (!token) throw new Error('O link está incompleto.');
    return validateResetToken(token);
  }, [token]);
  const link = useAsync(checkLink);

  const { submit, pending, error } = useSubmit(async () => {
    await resetPassword({ token, newPassword: password, confirmPassword: confirmation });
    navigate('/login', {
      replace: true,
      state: { notice: 'Senha alterada. Entre com a senha nova.', tone: 'success' },
    });
  });

  function handleSubmit(event) {
    event.preventDefault();
    const found = {};
    if (!isValidPassword(password)) found.password = 'A senha ainda não cumpre as três regras.';
    if (password !== confirmation) found.confirmation = 'As duas senhas precisam ser iguais.';
    setErrors(found);
    if (Object.keys(found).length === 0) submit();
  }

  return (
    <AuthLayout title="Criar senha nova" footer={<Link to="/login">Voltar para entrar</Link>}>
      <form className={styles.form} onSubmit={handleSubmit}>
        {link.loading && <Loading label="Conferindo o link" rows={2} />}
        {link.error && (
          <>
            <Notice tone="danger">{link.error.message}</Notice>
            <Button full to="/recover">
              Pedir um link novo
            </Button>
          </>
        )}
        {link.data && (
          <>
            {error && <Notice tone="danger">{error}</Notice>}
            <PasswordField
              label="Senha nova"
              autoComplete="new-password"
              showRules
              required
              value={password}
              error={errors.password}
              onChange={(event) => setPassword(event.target.value)}
            />
            <PasswordField
              label="Repita a senha nova"
              autoComplete="new-password"
              required
              value={confirmation}
              error={errors.confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
            />
            <Button type="submit" full pending={pending}>
              Salvar senha
            </Button>
          </>
        )}
      </form>
    </AuthLayout>
  );
}
