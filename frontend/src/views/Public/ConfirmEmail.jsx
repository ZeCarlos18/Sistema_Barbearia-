import { useCallback } from 'react';
import { useParams } from 'react-router-dom';
import Button from '../../components/ui/Button';
import Notice from '../../components/ui/Notice';
import { Loading } from '../../components/ui/States';
import useAsync from '../../hooks/useAsync';
import { confirmEmail } from '../../services/authService';
import AuthLayout from './AuthLayout';
import styles from './Public.module.css';

/** Destino do link enviado quando a pessoa troca o e-mail no perfil (C-10). */
export default function ConfirmEmail() {
  const { token } = useParams();
  const load = useCallback(() => confirmEmail(token), [token]);
  const { data, error, loading } = useAsync(load);

  return (
    <AuthLayout title="Confirmar e-mail">
      <div className={styles.form}>
        {loading && <Loading label="Confirmando o e-mail" rows={1} />}
        {error && <Notice tone="danger">{error.message}</Notice>}
        {data && <Notice tone="success">E-mail confirmado. Use o endereço novo para entrar.</Notice>}
        {!loading && (
          <Button full to="/">
            Continuar
          </Button>
        )}
      </div>
    </AuthLayout>
  );
}
