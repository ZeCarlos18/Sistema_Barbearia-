import { useState } from 'react';
import Button from '../../components/ui/Button';
import { CheckboxField, SelectField } from '../../components/ui/Field';
import Notice from '../../components/ui/Notice';
import { AsyncView } from '../../components/ui/States';
import { useToast } from '../../components/ui/toastContext';
import useAsync from '../../hooks/useAsync';
import useSubmit from '../../hooks/useSubmit';
import { getReminderPreferences, saveReminderPreferences } from '../../services/userService';
import styles from './Profile.module.css';

const LEAD_TIMES = [
  { value: 30, label: '30 minutos antes' },
  { value: 60, label: '1 hora antes' },
  { value: 120, label: '2 horas antes' },
  { value: 1440, label: '1 dia antes' },
];

function PreferencesForm({ saved }) {
  const toast = useToast();
  const [form, setForm] = useState(saved);
  const { submit, pending, error } = useSubmit(async () => {
    await saveReminderPreferences(form);
    toast('Lembretes salvos.');
  });

  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <CheckboxField
        label="Avisar no aplicativo"
        checked={form.appReminder}
        onChange={(event) => setForm({ ...form, appReminder: event.target.checked })}
      />
      <CheckboxField
        label="Avisar por e-mail"
        checked={form.emailReminder}
        onChange={(event) => setForm({ ...form, emailReminder: event.target.checked })}
      />
      <SelectField
        label="Quando avisar"
        value={form.leadTimeMinutes}
        disabled={!form.appReminder && !form.emailReminder}
        onChange={(event) => setForm({ ...form, leadTimeMinutes: Number(event.target.value) })}
      >
        {LEAD_TIMES.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </SelectField>
      {error && <Notice tone="danger">{error}</Notice>}
      <Button type="submit" variant="secondary" pending={pending}>
        Salvar lembretes
      </Button>
    </form>
  );
}

/** Preferências guardadas no servidor (C-05). */
export default function ReminderPreferences() {
  const state = useAsync(getReminderPreferences);
  return (
    <section>
      <h2>Lembretes</h2>
      <AsyncView state={state}>{(saved) => <PreferencesForm saved={saved} />}</AsyncView>
    </section>
  );
}
