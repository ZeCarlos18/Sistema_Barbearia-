import { FiBell, FiCheck, FiX } from 'react-icons/fi';
import styles from './Notice.module.css';

const ICONS = { danger: FiX, success: FiCheck, info: FiBell };

/** Aviso dentro da página. `solid` é a versão cheia, usada no aviso que some sozinho. */
export default function Notice({ tone = 'info', solid = false, children, action }) {
  const Icon = ICONS[tone];
  const className = [styles.notice, tone === 'danger' && styles.danger, solid && styles.solid]
    .filter(Boolean)
    .join(' ');
  return (
    <div className={className} role={tone === 'danger' ? 'alert' : 'status'}>
      <Icon size={20} strokeWidth={3} aria-hidden="true" />
      <div className={styles.text}>{children}</div>
      {action}
    </div>
  );
}
