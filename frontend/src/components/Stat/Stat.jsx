import styles from './Stat.module.css';

export function StatRow({ children }) {
  return <dl className={styles.row}>{children}</dl>;
}

export default function Stat({ label, value }) {
  return (
    <div className={styles.stat}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
