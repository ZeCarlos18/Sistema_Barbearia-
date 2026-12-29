import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getHomeRoute } from '../../components/AppShell/navigation';
import Button from '../../components/ui/Button';
import { PasswordField, TextField } from '../../components/ui/Field';
import Notice from '../../components/ui/Notice';
import useSubmit from '../../hooks/useSubmit';
import { login, register } from '../../services/authService';
import { formatPhone, isValidPhone, onlyDigits } from '../../utils/format';
import { isValidPassword } from '../../utils/passwordPolicy';
import { saveSession } from '../../utils/session';
import AuthLayout from './AuthLayout';
import styles from './Public.module.css';

export default function Register() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' });
  const [errors, setErrors] = useState({});

  function change(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  const { submit, pending, error } = useSubmit(async () => {
    const email = form.email.trim();
    await register({
      name: form.name.trim(),
      email,
      phone: onlyDigits(form.phone),
      password: form.password,
    });

    try {
      const { token, user } = await login({ email, password: form.password, remember: false });
      saveSession({ token, user, remember: false });
      navigate(getHomeRoute(String(user.role).toLowerCase()), { replace: true });
    } catch {
      // A conta existe; só a entrada automática falhou.
      navigate('/login', {
        replace: true,
        state: { email, notice: 'Conta criada. Entre com seu e-mail e senha.', tone: 'success' },
      });
    }
  });

  function handleSubmit(event) {
    event.preventDefault();
    const found = {};
    if (!form.name.trim()) found.name = 'Digite seu nome.';
    if (!isValidPhone(form.phone)) found.phone = 'Digite o DDD e o número, com 10 ou 11 dígitos.';
    if (!isValidPassword(form.password)) found.password = 'A senha ainda não cumpre as três regras.';
    setErrors(found);
    if (Object.keys(found).length === 0) submit();
  }

  return (
    <AuthLayout
      title="Criar conta"
      footer={
        <>
          Já tem conta? <Link to="/login">Entrar</Link>
        </>
      }
    >
      <form className={styles.form} onSubmit={handleSubmit}>
        {error && <Notice tone="danger">{error}</Notice>}
        <TextField
          label="Nome completo"
          name="name"
          autoComplete="name"
          required
          value={form.name}
          error={errors.name}
          onChange={(event) => change('name', event.target.value)}
        />
        <TextField
          label="E-mail"
          type="email"
          name="email"
          autoComplete="email"
          required
          value={form.email}
          onChange={(event) => change('email', event.target.value)}
        />
        <TextField
          label="Celular com DDD"
          type="tel"
          name="phone"
          autoComplete="tel-national"
          inputMode="numeric"
          placeholder="(11) 98888-8888"
          required
          value={form.phone}
          error={errors.phone}
          onChange={(event) => change('phone', formatPhone(event.target.value))}
        />
        <PasswordField
          label="Senha"
          name="password"
          autoComplete="new-password"
          showRules
          required
          value={form.password}
          error={errors.password}
          onChange={(event) => change('password', event.target.value)}
        />
        <Button type="submit" full pending={pending}>
          Criar conta
        </Button>
        <p className={styles.note}>
          Usamos nome, e-mail e celular para marcar e avisar sobre seus horários.{' '}
          <Link to="/privacidade">Ver como tratamos seus dados</Link>.
        </p>
      </form>
    </AuthLayout>
  );
}
