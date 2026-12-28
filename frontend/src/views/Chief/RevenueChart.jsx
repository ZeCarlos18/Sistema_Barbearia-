import { addDays, formatLongDay, formatShortDay, toDay, todayISO } from '../../utils/dateUtils';
import { formatMoney, plural } from '../../utils/format';
import styles from './RevenueChart.module.css';

const DAYS = 14;

const byDay = (values) =>
  Object.fromEntries(Object.entries(values || {}).map(([key, value]) => [toDay(key), Number(value)]));

/** Faturado por dia nas últimas duas semanas, com os valores também em tabela. */
export default function RevenueChart({ revenueByDate, cutsByDate }) {
  const revenue = byDay(revenueByDate);
  const cuts = byDay(cutsByDate);
  const first = addDays(todayISO(), 1 - DAYS);
  const days = Array.from({ length: DAYS }, (_, index) => {
    const day = addDays(first, index);
    return { day, value: revenue[day] || 0, count: cuts[day] || 0 };
  });
  const max = Math.max(...days.map(({ value }) => value));

  return (
    <section>
      <h2>Faturado nos últimos {DAYS} dias</h2>
      {max === 0 ? (
        <p className={styles.empty}>Nenhum atendimento concluído neste período.</p>
      ) : (
        <>
          <div className={styles.chart} aria-hidden="true">
            <span className={styles.max}>{formatMoney(max)}</span>
            {days.map(({ day, value, count }, index) => (
              <div key={day} className={styles.column}>
                <span className={styles.tooltip}>
                  {formatShortDay(day)}: {formatMoney(value)}, {plural(count, 'atendimento', 'atendimentos')}
                </span>
                <span className={styles.plot}>
                  <span className={styles.bar} style={{ height: `${(value / max) * 100}%` }} />
                </span>
                <span className={index % 2 === 1 ? styles.label : `${styles.label} ${styles.extra}`}>
                  {formatShortDay(day)}
                </span>
              </div>
            ))}
          </div>
          <details className={styles.table}>
            <summary>Ver em tabela</summary>
            <table>
              <thead>
                <tr>
                  <th scope="col">Dia</th>
                  <th scope="col">Atendimentos</th>
                  <th scope="col">Faturado</th>
                </tr>
              </thead>
              <tbody>
                {days
                  .filter(({ count }) => count > 0)
                  .map(({ day, value, count }) => (
                    <tr key={day}>
                      <th scope="row">{formatLongDay(day)}</th>
                      <td>{count}</td>
                      <td>{formatMoney(value)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </details>
        </>
      )}
    </section>
  );
}
