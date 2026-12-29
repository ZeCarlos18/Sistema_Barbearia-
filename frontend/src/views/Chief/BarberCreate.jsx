import { useRef, useState } from 'react';
import { FiCamera } from 'react-icons/fi';
import PageHeader from '../../components/PageHeader';
import Avatar from '../../components/ui/Avatar';
import Button from '../../components/ui/Button';
import { TextField } from '../../components/ui/Field';
import Notice from '../../components/ui/Notice';
import SplitTicket from '../../components/ui/SplitTicket';
import useSubmit from '../../hooks/useSubmit';
import { createBarber, resendInvite } from '../../services/adminService';
import { formatPhone, isValidEmail, isValidPhone, onlyDigits } from '../../utils/format';
import { readPhoto } from '../../utils/photo';
import { describeWeek, formatHour } from '../../utils/schedule';
import styles from './BarberCreate.module.css';

const WEEK = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const BACK = { to: '/team', label: 'Equipe' };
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

/** O barbeiro como vai aparecer para os clientes; `photo` é a foto ou o botão de escolher. */
function Preview({ form, photo, title }) {
  const { availableDays: days, startTime, endTime } = form;
  const name = form.name.trim();
  return (
    <div className={styles.preview}>
      {title && <h2>{title}</h2>}
      {photo}
      <div className={styles.who}>
        <h3 className={name ? styles.typed : undefined}>{name || 'Nome do barbeiro'}</h3>
        <p>
          {days.length > 0 && <span>Atende {describeWeek(days)}</span>}
          {startTime && endTime && (
            <span>
              Das {formatHour(startTime)} às {formatHour(endTime)}
            </span>
          )}
        </p>
      </div>
    </div>
  );
}

function Created({ result, form, onAgain }) {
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
      <PageHeader title={`${form.name.trim()} entrou na equipe`} back={BACK} />
      <SplitTicket
        narrow
        aside={
          <Preview form={form} photo={<Avatar name={form.name} photoUrl={form.photoUrl} size={null} />} />
        }
      >
        {password && (
          <div className={styles.password}>
            <h2>Senha temporária</h2>
            <code>{password}</code>
            <p>Entregue esta senha ao barbeiro. Ela aparece só agora, e a troca é feita na tela Perfil.</p>
          </div>
        )}
        {inviteSent === true && <p>O convite foi enviado por e-mail, com o link para criar a senha.</p>}
        {inviteSent === false && (
          <Notice tone="danger">
            {resend.error || 'A conta foi criada, mas o convite não saiu por e-mail.'}
          </Notice>
        )}
        {(password || inviteSent === false) && (
          <div className={styles.buttons}>
            {password && <Button onClick={copy}>{copied ? 'Senha copiada' : 'Copiar senha'}</Button>}
            {inviteSent === false && (
              <Button variant="secondary" pending={resend.pending} onClick={resend.submit}>
                Reenviar convite
              </Button>
            )}
          </div>
        )}
      </SplitTicket>
      <div className={`${styles.buttons} ${styles.after}`}>
        <Button to="/team">Ver equipe</Button>
        <Button variant="secondary" onClick={onAgain}>
          Cadastrar outro
        </Button>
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
        form={form}
        onAgain={() => {
          setForm(EMPTY);
          setResult(null);
        }}
      />
    );
  }

  const photo = (
    <div className={styles.photo}>
      <button
        type="button"
        className={form.photoUrl ? undefined : styles.empty}
        aria-label={form.photoUrl ? 'Trocar foto' : undefined}
        onClick={() => fileInput.current.click()}
      >
        {form.photoUrl ? (
          <Avatar name={form.name} photoUrl={form.photoUrl} size={null} />
        ) : (
          <>
            <FiCamera size={24} strokeWidth={2.5} aria-hidden="true" />
            Pôr foto
          </>
        )}
      </button>
      {form.photoUrl && (
        <Button variant="link" onClick={() => change('photoUrl', '')}>
          Tirar foto
        </Button>
      )}
      <input
        ref={fileInput}
        type="file"
        accept="image/png, image/jpeg, image/webp"
        aria-label="Foto do barbeiro"
        hidden
        onChange={choosePhoto}
      />
    </div>
  );

  return (
    <>
      <PageHeader title="Nova ficha de barbeiro" back={BACK} />
      <SplitTicket
        narrow
        as="form"
        noValidate
        asideFirst
        onSubmit={handleSubmit}
        aside={
          <>
            <Preview form={form} photo={photo} title="Como o cliente vai ver" />
            {errors.photoUrl && <Notice tone="danger">{errors.photoUrl}</Notice>}
          </>
        }
      >
        <TextField
          label="Nome completo"
          autoComplete="off"
          value={form.name}
          error={errors.name}
          onChange={(event) => change('name', event.target.value)}
        />
        <div className={styles.contact}>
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
        </div>

        <div className={styles.week}>
          <fieldset className={styles.days}>
            <legend>Dias de atendimento</legend>
            <div>
              {WEEK.map((label, day) => (
                <button
                  key={label}
                  type="button"
                  aria-label={label}
                  aria-pressed={form.availableDays.includes(day)}
                  onClick={() => toggleDay(day)}
                >
                  {label.slice(0, 3)}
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

        </div>

        {error && <Notice tone="danger">{error}</Notice>}
        <div className={styles.buttons}>
          <Button type="submit" pending={pending}>
            Cadastrar barbeiro
          </Button>
          <Button variant="subtle" to="/team">
            Cancelar
          </Button>
        </div>
      </SplitTicket>
    </>
  );
}
