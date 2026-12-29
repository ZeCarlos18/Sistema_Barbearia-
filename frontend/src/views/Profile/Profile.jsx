import { useState } from 'react';
import { FiLogOut } from 'react-icons/fi';
import { Link, useOutletContext } from 'react-router-dom';
import PageHeader from '../../components/PageHeader';
import Button from '../../components/ui/Button';
import { PasswordField, TextField } from '../../components/ui/Field';
import Notice from '../../components/ui/Notice';
import { AsyncView } from '../../components/ui/States';
import { useToast } from '../../components/ui/toastContext';
import { FEATURES, isEnabled } from '../../config/features';
import useAsync from '../../hooks/useAsync';
import useSubmit from '../../hooks/useSubmit';
import { getProfile, updateProfile } from '../../services/userService';
import { formatPhone, isValidEmail, isValidPhone, onlyDigits } from '../../utils/format';
import { isValidPassword } from '../../utils/passwordPolicy';
import { getStoredUser, updateSession } from '../../utils/session';
import AccountData from './AccountData';
import ReminderPreferences from './ReminderPreferences';
import styles from './Profile.module.css';

function PersonalData({ profile, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState({
    name: profile.name,
    email: profile.email,
    phone: formatPhone(profile.phone),
    oldPassword: '',
  });
  const [errors, setErrors] = useState({});
  const [pendingEmail, setPendingEmail] = useState('');
  const emailChanged = form.email.trim().toLowerCase() !== profile.email.toLowerCase();
  const changed =
    emailChanged || form.name !== profile.name || onlyDigits(form.phone) !== (profile.phone || '');

  function change(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  const { submit, pending, error } = useSubmit(async () => {
    const payload = await updateProfile({
      name: form.name.trim(),
      phone: onlyDigits(form.phone),
      ...(emailChanged && { email: form.email.trim(), oldPassword: form.oldPassword }),
    });
    updateSession({ token: payload.token, user: { name: form.name.trim() } });
    setPendingEmail(payload.data?.pendingEmail || '');
    toast('Dados salvos.');
    onSaved();
  });

  function handleSubmit(event) {
    event.preventDefault();
    const found = {};
    if (!form.name.trim()) found.name = 'Digite seu nome.';
    if (!isValidEmail(form.email)) found.email = 'Digite um e-mail válido.';
    if (form.phone && !isValidPhone(form.phone)) {
      found.phone = 'Digite o DDD e o número, com 10 ou 11 dígitos.';
    }
    if (emailChanged && !form.oldPassword) found.oldPassword = 'Digite sua senha para trocar o e-mail.';
    setErrors(found);
    if (Object.keys(found).length === 0) submit();
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      {pendingEmail && (
        <Notice>Abra o link que enviamos para {pendingEmail}. O e-mail só muda depois disso.</Notice>
      )}
      <TextField
        label="Nome completo"
        autoComplete="name"
        value={form.name}
        error={errors.name}
        onChange={(event) => change('name', event.target.value)}
      />
      <TextField
        label="E-mail"
        type="email"
        autoComplete="email"
        value={form.email}
        error={errors.email}
        onChange={(event) => change('email', event.target.value)}
      />
      {emailChanged && (
        <PasswordField
          label="Senha atual, para confirmar o novo e-mail"
          autoComplete="current-password"
          value={form.oldPassword}
          error={errors.oldPassword}
          onChange={(event) => change('oldPassword', event.target.value)}
        />
      )}
      <TextField
        label="Celular com DDD"
        type="tel"
        inputMode="numeric"
        autoComplete="tel-national"
        value={form.phone}
        error={errors.phone}
        onChange={(event) => change('phone', formatPhone(event.target.value))}
      />
      {error && <Notice tone="danger">{error}</Notice>}
      <Button type="submit" disabled={!changed} pending={pending}>
        Salvar dados
      </Button>
    </form>
  );
}

function ChangePassword() {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [errors, setErrors] = useState({});

  const { submit, pending, error } = useSubmit(async () => {
    const payload = await updateProfile({ oldPassword: current, newPassword: next });
    updateSession({ token: payload.token });
    setOpen(false);
    setCurrent('');
    setNext('');
    toast('Senha alterada.');
  });

  if (!open) {
    return (
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Trocar senha
      </Button>
    );
  }

  function handleSubmit(event) {
    event.preventDefault();
    const found = {};
    if (!current) found.current = 'Digite a senha atual.';
    if (!isValidPassword(next)) found.next = 'A senha ainda não cumpre as três regras.';
    setErrors(found);
    if (Object.keys(found).length === 0) submit();
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      <PasswordField
        label="Senha atual"
        autoComplete="current-password"
        value={current}
        error={errors.current}
        onChange={(event) => setCurrent(event.target.value)}
      />
      <PasswordField
        label="Senha nova"
        autoComplete="new-password"
        showRules
        value={next}
        error={errors.next}
        onChange={(event) => setNext(event.target.value)}
      />
      {error && <Notice tone="danger">{error}</Notice>}
      <div className={styles.buttons}>
        <Button type="submit" pending={pending}>
          Salvar senha
        </Button>
        <Button variant="secondary" onClick={() => setOpen(false)}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

/** Mesma tela para cliente, barbeiro e chefe. */
export default function Profile() {
  const { onLogout } = useOutletContext();
  const { role } = getStoredUser();
  const state = useAsync(getProfile);

  return (
    <>
      <PageHeader
        title="Perfil"
        actions={
          <Button variant="secondary" icon={FiLogOut} onClick={onLogout}>
            Sair da conta
          </Button>
        }
      />
      <div className={styles.sheet}>
        <section>
          <h2>Seus dados</h2>
          <AsyncView state={state}>
            {(profile) => (
              <PersonalData
                key={`${profile.name}|${profile.email}|${profile.phone}`}
                profile={profile}
                onSaved={state.reload}
              />
            )}
          </AsyncView>
        </section>
        <div className={styles.settings}>
          {isEnabled(FEATURES.reminders) && <ReminderPreferences />}
          <section>
            <h2>Senha</h2>
            <ChangePassword />
          </section>
          <section>
            <h2>Privacidade</h2>
            <Link className={styles.link} to="/privacidade">
              Ver como tratamos seus dados
            </Link>
            {isEnabled(FEATURES.account) && role === 'client' && <AccountData />}
          </section>
        </div>
      </div>
    </>
  );
}
