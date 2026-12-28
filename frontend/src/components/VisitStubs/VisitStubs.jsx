import { visitState } from '../../utils/schedule';
import styles from './VisitStubs.module.css';

/** Um canhoto por cliente do dia. É só o desenho: quem usa escreve a contagem ao lado. */
export default function VisitStubs({ appointments, small = false }) {
  return (
    <div className={small ? `${styles.stubs} ${styles.small}` : styles.stubs} aria-hidden="true">
      {appointments.map((item) => (
        <span key={item.id} className={styles[visitState(item)]} />
      ))}
    </div>
  );
}

export function StubLegend() {
  return (
    <ul className={styles.legend} aria-hidden="true">
      <li className={styles.done}>Atendido</li>
      <li className={styles.now}>Agora</li>
      <li>Por vir</li>
    </ul>
  );
}
