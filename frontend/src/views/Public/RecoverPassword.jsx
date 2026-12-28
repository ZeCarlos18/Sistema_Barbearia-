import { useState } from 'react';
import { Link } from 'react-router-dom';
import Button from '../../components/ui/Button';
import { TextField } from '../../components/ui/Field';
import Notice from '../../components/ui/Notice';
import useSubmit from '../../hooks/useSubmit';
import { requestPasswordReset } from '../../services/authService';
import AuthLayout from './AuthLayout';
import styles from './Public.module.css';

export default function RecoverPassword() {
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState('');
  const { submit, pending, error } = useSubmit(async () => {
    await requestPasswordReset(email.trim());
    setSentTo(email.trim());
  });

  return (
    <AuthLayout
      title="Recuperar senha"
      description="Digite o e-mail da sua conta. Enviaremos um link para criar uma senha nova."
      footer={<Link to="/login">Voltar para entrar</Link>}
    >
      <form
        className={styles.form}
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        {error && <Notice tone="danger">{error}</Notice>}
        {sentTo && (
          <Notice tone="success">
            Se houver uma conta com {sentTo}, o link chega em alguns minutos. Confira também o spam.
          </Notice>
        )}
        <TextField
          label="E-mail"
          type="email"
          name="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <Button type="submit" full pending={pending} variant={sentTo ? 'secondary' : 'primary'}>
          {sentTo ? 'Enviar de novo' : 'Enviar link'}
        </Button>
      </form>
    </AuthLayout>
  );
}
