import { useId } from 'react';
import Notice from './Notice';
import styles from './Choices.module.css';

/**
 * Escolha entre poucas opções, todas à vista. `options`: { value, label, note }.
 * Com `multiple`, `value` é uma lista e cada toque marca ou desmarca.
 */
export default function Choices({ legend, value, options, error, multiple = false, max, onChange }) {
  const name = useId();
  const isChecked = (id) => (multiple ? value.includes(id) : String(value) === id);

  function pick(id) {
    if (!multiple) onChange(id);
    else onChange(value.includes(id) ? value.filter((item) => item !== id) : [...value, id]);
  }

  return (
    <fieldset className={styles.choices}>
      <legend>{legend}</legend>
      <div className={multiple ? styles.multiple : undefined}>
        {options.map((option) => (
          <label key={option.value}>
            <input
              className="visually-hidden"
              type={multiple ? 'checkbox' : 'radio'}
              name={name}
              value={option.value}
              checked={isChecked(String(option.value))}
              disabled={multiple && value.length >= max && !isChecked(String(option.value))}
              onChange={() => pick(String(option.value))}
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
