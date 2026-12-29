import styles from './Brand.module.css';

export default function Brand() {
  return (
    <span className={styles.brand}>
      <svg viewBox="16 6 68 88" aria-hidden="true">
        <path
          className={styles.ticket}
          d="M16 6H64a20 20 0 0 1 20 20V39a11 11 0 0 0 0 22V74a20 20 0 0 1-20 20H16V58a8 8 0 0 0 0-16Z"
        />
        <path className={styles.next} d="M42 20H67L60 42H35Z" />
        <path className={styles.now} d="M42 58H67L60 80H35Z" />
      </svg>
      Barber Pro
    </span>
  );
}
