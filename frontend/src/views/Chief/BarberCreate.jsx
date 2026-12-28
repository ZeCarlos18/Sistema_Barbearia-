import { useRef, useState } from 'react';
import { FiCopy } from 'react-icons/fi';
import PageHeader from '../../components/PageHeader';
import Avatar from '../../components/ui/Avatar';
import Button from '../../components/ui/Button';
import { TextField } from '../../components/ui/Field';
import Notice from '../../components/ui/Notice';
import useSubmit from '../../hooks/useSubmit';
import { createBarber, resendInvite } from '../../services/adminService';
import { formatPhone, isValidEmail, isValidPhone, onlyDigits } from '../../utils/format';
import { readPhoto } from '../../utils/photo';
import styles from './Chief.module.css';

const WEEK = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const ONLY_LETTERS = /^[\p{L}\s]+$/u;
const EMPTY = {
  name: '',
  email: '',
  phone: '',
  photoUrl: '',
  availableDays: [1, 2, 3, 4, 5, 6],
  startTime: '09:00',
  endTime: '19:00',
};

function validate(form) {
  const errors = {};
  if (!form.name.trim()) errors.name = 'Digite o nome.';
  else if (!ONLY_LETTERS.test(form.name.trim())) errors.name = 'Use só letras e espaços.';
  if (!isValidEmail(form.email)) errors.email = 'Digite um e-mail válido.';
  if (!isValidPhone(form.phone)) errors.phone = 'Digite o DDD e o número, com 10 ou 11 dígitos.';
  if (form.availableDays.length === 0) errors.availableDays = 'Marque pelo menos um dia.';
  if (!form.startTime || form.startTime >= form.endTime) {
    errors.endTime = 'O fim precisa ser depois do início.';
  }
  return errors;
}

function Created({ result, name, onAgain }) {
  const [copied, setCopied] = useState(false);
  const [inviteSent, setInviteSent] = useState(result.inviteSent);
  const password = result.generatedPassword;
  const resend = useSubmit(async () => {
    const answer = await resendInvite(result.data.id);
    setInviteSent(answer.inviteSent);
  });

  async function copy() {
    try {
      await navigator.clipboard.writeText(password);
      setCopied(true);
    } catch {
      // Sem permissão para copiar, a senha continua visível para anotar.
    }
  }

  return (
    <>
      <PageHeader title={`${name} entrou na equipe`} back={{ to: '/team', label: 'Equipe' }} />
      <div className={styles.created}>
        {password && (
          <>
            <p>
              Entregue esta senha temporária ao barbeiro. Ela aparece só agora, e a troca é feita na tela
              Perfil.
            </p>
            <div className={styles.password}>
              <code>{password}</code>
              <Button variant="secondary" icon={FiCopy} onClick={copy}>
                {copied ? 'Copiada' : 'Copiar'}
              </Button>
            </div>
          </>
        )}
        {inviteSent === true && <p>O convite foi enviado por e-mail, com o link para criar a senha.</p>}
        {inviteSent === false && (
          <Notice
            tone="danger"
            action={
              <Button variant="secondary" pending={resend.pending} onClick={resend.submit}>
                Reenviar convite
              </Button>
            }
          >
            {resend.error || 'A conta foi criada, mas o convite não saiu por e-mail.'}
          </Notice>
        )}
        <div className={styles.buttons}>
          <Button to="/team">Ver equipe</Button>
          <Button variant="secondary" onClick={onAgain}>
            Cadastrar outro
          </Button>
        </div>
      </div>
    </>
  );
}

export default function BarberCreate() {
  const fileInput = useRef(null);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [result, setResult] = useState(null);

  function change(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  function toggleDay(day) {
    const days = form.availableDays.includes(day)
      ? form.availableDays.filter((item) => item !== day)
      : [...form.availableDays, day].sort();
    change('availableDays', days);
  }

  async function choosePhoto(event) {
    const [file] = event.target.files;
    event.target.value = '';
    if (!file) return;
    try {
      change('photoUrl', await readPhoto(file));
    } catch (failure) {
      setErrors((current) => ({ ...current, photoUrl: failure.message }));
    }
  }

  const { submit, pending, error } = useSubmit(async () => {
    setResult(
      await createBarber({
        ...form,
        name: form.name.trim(),
        email: form.email.trim(),
        phone: onlyDigits(form.phone),
      }),
    );
  });

  function handleSubmit(event) {
    event.preventDefault();
    const found = validate(form);
    setErrors(found);
    if (Object.keys(found).length === 0) submit();
  }

  if (result) {
    return (
      <Created
        result={result}
        name={form.name.trim()}
        onAgain={() => {
          setForm(EMPTY);
          setResult(null);
        }}
      />
    );
  }

  return (
    <>
      <PageHeader title="Cadastrar barbeiro" back={{ to: '/team', label: 'Equipe' }} />
      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        <div className={styles.photo}>
          <Avatar name={form.name} photoUrl={form.photoUrl} size={72} />
          <div>
            <div className={styles.buttons}>
              <Button variant="secondary" onClick={() => fileInput.current.click()}>
                {form.photoUrl ? 'Trocar foto' : 'Escolher foto'}
              </Button>
              {form.photoUrl && (
                <Button variant="quiet" onClick={() => change('photoUrl', '')}>
                  Tirar foto
                </Button>
              )}
            </div>
            <p>Opcional. Sem foto, aparecem as iniciais.</p>
          </div>
          <input
            ref={fileInput}
            type="file"
            accept="image/png, image/jpeg, image/webp"
            aria-label="Foto do barbeiro"
            hidden
            onChange={choosePhoto}
          />
        </div>
        {errors.photoUrl && <Notice tone="danger">{errors.photoUrl}</Notice>}

        <TextField
          label="Nome completo"
          autoComplete="off"
          value={form.name}
          error={errors.name}
          onChange={(event) => change('name', event.target.value)}
        />
        <TextField
          label="E-mail"
          type="email"
          autoComplete="off"
          value={form.email}
          error={errors.email}
          onChange={(event) => change('email', event.target.value)}
        />
        <TextField
          label="Celular com DDD"
          type="tel"
          inputMode="numeric"
          autoComplete="off"
          placeholder="(11) 98888-8888"
          value={form.phone}
          error={errors.phone}
          onChange={(event) => change('phone', formatPhone(event.target.value))}
        />

        <fieldset className={styles.days}>
          <legend>Dias de atendimento</legend>
          <div>
            {WEEK.map((label, day) => (
              <button
                key={label}
                type="button"
                aria-pressed={form.availableDays.includes(day)}
                onClick={() => toggleDay(day)}
              >
                {label}
              </button>
            ))}
          </div>
          {errors.availableDays && <Notice tone="danger">{errors.availableDays}</Notice>}
        </fieldset>

        <div className={styles.hours}>
          <TextField
            label="Começa às"
            type="time"
            step="1800"
            value={form.startTime}
            onChange={(event) => change('startTime', event.target.value)}
          />
          <TextField
            label="Termina às"
            type="time"
            step="1800"
            value={form.endTime}
            error={errors.endTime}
            onChange={(event) => change('endTime', event.target.value)}
          />
        </div>

        {error && <Notice tone="danger">{error}</Notice>}
        <Button type="submit" pending={pending}>
          Cadastrar barbeiro
        </Button>
      </form>
    </>
  );
}
