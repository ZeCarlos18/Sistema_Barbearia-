import { useId } from 'react';
import Notice from './Notice';
import styles from './Choices.module.css';

/** Uma escolha entre poucas opções, todas à vista. `options`: { value, label, note }. */
export default function Choices({ legend, value, options, error, onChange }) {
  const name = useId();
  return (
    <fieldset className={styles.choices}>
      <legend>{legend}</legend>
      <div>
        {options.map((option) => (
          <label key={option.value}>
            <input
              className="visually-hidden"
              type="radio"
              name={name}
              value={option.value}
              checked={String(option.value) === String(value)}
              onChange={() => onChange(String(option.value))}
            />
            <strong>{option.label}</strong>
            {option.note && <span>{option.note}</span>}
          </label>
        ))}
      </div>
      {error && <Notice tone="danger">{error}</Notice>}
    </fieldset>
  );
}
