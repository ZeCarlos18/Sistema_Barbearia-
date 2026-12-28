import { useState } from 'react';
import Button from '../../components/ui/Button';
import { addDays, formatLongDay, formatShortDay, parseDay, toDay, todayISO } from '../../utils/dateUtils';
import { formatMoney, plural } from '../../utils/format';
import styles from './RevenueChart.module.css';

const DAYS = 14;
const reais = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });

const byDay = (values) =>
  Object.fromEntries(Object.entries(values || {}).map(([key, value]) => [toDay(key), Number(value)]));

/** Faturado por dia nas últimas duas semanas, em gráfico ou em tabela. */
export default function RevenueChart({ revenueByDate, cutsByDate }) {
  const [asTable, setAsTable] = useState(false);
  const revenue = byDay(revenueByDate);
  const cuts = byDay(cutsByDate);
  const first = addDays(todayISO(), 1 - DAYS);
  const days = Array.from({ length: DAYS }, (_, index) => {
    const day = addDays(first, index);
    return { day, value: revenue[day] || 0, count: cuts[day] || 0 };
  });
  const max = Math.max(...days.map(({ value }) => value));
  const highest = days.findIndex(({ value }) => value === max);
  const today = days.length - 1;

  return (
    <section>
      <header className={styles.header}>
        <h2>Faturado nos últimos {DAYS} dias, em reais</h2>
        {max > 0 && (
          <Button variant="link" onClick={() => setAsTable(!asTable)}>
            {asTable ? 'Ver em gráfico' : 'Ver em tabela'}
          </Button>
        )}
      </header>
      {max === 0 && <p className={styles.empty}>Nenhum atendimento concluído neste período.</p>}
      {max > 0 && !asTable && (
        <div className={styles.chart} aria-hidden="true">
          {days.map(({ day, value, count }, index) => (
            <div key={day} className={styles.column}>
              <span className={styles.tooltip}>
                {formatShortDay(day)}: {formatMoney(value)}, {plural(count, 'atendimento', 'atendimentos')}
              </span>
              <span className={styles.plot}>
                {value > 0 && (
                  <span
                    className={
                      index === highest || index === today ? styles.value : `${styles.value} ${styles.extra}`
                    }
                  >
                    {reais.format(value)}
                  </span>
                )}
                <span className={styles.bar} style={{ height: `${(value / max) * 100}%` }} />
              </span>
              <span className={(today - index) % 2 ? `${styles.label} ${styles.extra}` : styles.label}>
                {index === today ? 'hoje' : parseDay(day).getDate()}
              </span>
            </div>
          ))}
        </div>
      )}
      {max > 0 && asTable && (
        <table className={styles.table}>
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
      )}
    </section>
  );
}
