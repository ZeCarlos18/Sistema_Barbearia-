import styles from './Ticket.module.css';

/**
 * Bilhete de papel. Com `stub`, ganha o picote e o canhoto, onde ficam as ações.
 * `side` põe o canhoto à direita quando o espaço dá.
 * `tone="now"` é o bilhete vermelho, reservado para o que pede atenção agora.
 */
export default function Ticket({ as: Tag = 'article', tone, stub, side = false, children }) {
  const className = [styles.ticket, stub && styles.torn, side && styles.side, styles[tone]]
    .filter(Boolean)
    .join(' ');
  const ticket = (
    <Tag className={className}>
      <div className={styles.main}>{children}</div>
      {stub && <div className={styles.stub}>{stub}</div>}
    </Tag>
  );
  return side ? <div className={styles.frame}>{ticket}</div> : ticket;
}

/** A hora em destaque. Cresce com o bilhete até `max` pixels. */
export function TicketTime({ max = 136, children }) {
  return (
    <div className={styles.timeBox}>
      <strong className={styles.time} style={{ '--max': `${max}px` }}>
        {children}
      </strong>
    </div>
  );
}
