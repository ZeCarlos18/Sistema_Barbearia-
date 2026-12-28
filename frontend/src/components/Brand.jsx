import styles from './Brand.module.css';

export default function Brand({ large = false }) {
  return (
    <span className={large ? `${styles.brand} ${styles.large}` : styles.brand}>
      <svg viewBox="4 6 32 28" aria-hidden="true">
        <path className={styles.ticket} d="M4 6h32v9a5 5 0 0 0 0 10v9H4v-9a5 5 0 0 0 0-10z" />
        <path className={styles.stripes} d="M12 30 22 10M20 30 30 10" />
      </svg>
      Barber Pro
    </span>
  );
}
