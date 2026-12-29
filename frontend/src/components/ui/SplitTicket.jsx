import useWide from '../../hooks/useWide';
import styles from './SplitTicket.module.css';

/**
 * Bilhete grande em duas partes no computador. No celular as partes ficam soltas, uma depois
 * da outra; `asideFirst` põe a menor na frente. `narrow`: a menor fica com menos largura.
 */
export default function SplitTicket({
  as: Tag = 'div',
  aside,
  asideFirst = false,
  narrow = false,
  children,
  ...props
}) {
  const before = !useWide() && asideFirst;
  const side = <div className={styles.aside}>{aside}</div>;
  return (
    <Tag className={narrow ? `${styles.ticket} ${styles.narrow}` : styles.ticket} {...props}>
      {before && side}
      <div className={styles.main}>{children}</div>
      {!before && side}
    </Tag>
  );
}
