import { useId, useState } from 'react';
import { FiAlertCircle, FiCheck } from 'react-icons/fi';
import { PASSWORD_RULES } from '../../utils/passwordPolicy';
import styles from './Field.module.css';

function FieldShell({ id, label, hint, error, hideLabel = false, children }) {
  return (
    <div className={styles.field}>
      <label className={hideLabel ? 'visually-hidden' : styles.label} htmlFor={id}>
        {label}
      </label>
      {children}
      {hint && !error && (
        <p className={styles.hint} id={`${id}-hint`}>
          {hint}
        </p>
      )}
      {error && (
        <p className={styles.error} id={`${id}-error`}>
          <FiAlertCircle size={16} aria-hidden="true" />
          {error}
        </p>
      )}
    </div>
  );
}

function describedBy(id, { hint, error }) {
  if (error) return `${id}-error`;
  return hint ? `${id}-hint` : undefined;
}

export function TextField({ label, hint, error, ...props }) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} hint={hint} error={error}>
      <input
        id={id}
        className={styles.input}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy(id, { hint, error })}
        {...props}
      />
    </FieldShell>
  );
}

export function SelectField({ label, hint, error, boxed = false, children, ...props }) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} hint={hint} error={error} hideLabel={boxed}>
      <select
        id={id}
        className={boxed ? `${styles.input} ${styles.boxed}` : styles.input}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy(id, { hint, error })}
        {...props}
      >
        {children}
      </select>
    </FieldShell>
  );
}

/** Com `showRules`, mostra a regra de senha nova e marca o que já foi cumprido. */
export function PasswordField({ label, error, showRules = false, value, ...props }) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const description = error ? `${id}-error` : showRules ? `${id}-rules` : undefined;

  return (
    <FieldShell id={id} label={label} error={error}>
      <div className={styles.password}>
        <input
          id={id}
          className={styles.input}
          type={visible ? 'text' : 'password'}
          value={value}
          aria-invalid={Boolean(error)}
          aria-describedby={description}
          {...props}
        />
        <button
          type="button"
          aria-label={visible ? 'Esconder senha' : 'Mostrar senha'}
          onClick={() => setVisible((current) => !current)}
        >
          {visible ? 'Esconder' : 'Mostrar'}
        </button>
      </div>
      {showRules && (
        <ul className={styles.rules} id={`${id}-rules`}>
          {PASSWORD_RULES.map((rule) => {
            const done = rule.test(value);
            return (
              <li key={rule.id} className={done ? styles.ruleDone : undefined}>
                <FiCheck size={18} strokeWidth={4} aria-hidden="true" />
                {rule.label}
                {done && <span className="visually-hidden">: cumprido</span>}
              </li>
            );
          })}
        </ul>
      )}
    </FieldShell>
  );
}

export function CheckboxField({ label, ...props }) {
  return (
    <label className={styles.checkbox}>
      <input type="checkbox" {...props} />
      <span>{label}</span>
    </label>
  );
}
