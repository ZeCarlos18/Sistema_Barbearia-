import { FiCheck } from 'react-icons/fi';
import styles from './StatusBadge.module.css';

/* Cada situação tem texto e forma próprios: dá para entender sem depender da cor. */
const STATUS = {
  pending: { label: 'Pendente', look: 'pending' },
  confirmed: { label: 'Confirmado', look: 'plain' },
  completed: { label: 'Concluído', look: 'done' },
  cancelled: { label: 'Cancelado', look: 'cancelled' },
  now: { label: 'Atendendo', look: 'now' },
  no_show: { label: 'Não compareceu', look: 'muted' },
};

export default function StatusBadge({ status }) {
  const { label, look } = STATUS[status] || { label: status, look: 'plain' };
  return <Badge look={look}>{label}</Badge>;
}

export function Badge({ look = 'muted', children }) {
  return (
    <span className={[styles.badge, styles[look]].filter(Boolean).join(' ')}>
      {look === 'done' && <FiCheck size={16} strokeWidth={3} aria-hidden="true" />}
      {children}
    </span>
  );
}
