import styles from './DetailList.module.css';

/** Pares de rótulo e valor, separados pelo picote. `items`: [[rótulo, valor]]. */
export default function DetailList({ items }) {
  return (
    <dl className={styles.list}>
      {items.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
