import styles from './Booking.module.css';

/** As três escolhas como canhotos: em branco as já feitas, que podem ser trocadas. */
export default function BookingSteps({ current, choices }) {
  return (
    <ol className={styles.steps} aria-label="Etapas do agendamento">
      {choices.map(({ label, value, onEdit }, index) => (
        <li key={label} aria-current={index === current ? 'step' : undefined}>
          {index < current ? (
            <button type="button" onClick={onEdit} aria-label={`Trocar ${label.toLowerCase()}: ${value}`}>
              <span>{label}</span>
              <strong>{value}</strong>
            </button>
          ) : (
            <span>{label}</span>
          )}
        </li>
      ))}
    </ol>
  );
}
