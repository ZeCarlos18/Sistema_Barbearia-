import { Link } from 'react-router-dom';
import styles from './Button.module.css';

/** Botão ou, com `to` (página) ou `href` (telefone), link com a mesma aparência. */
export default function Button({
  variant = 'primary',
  full = false,
  pending = false,
  icon: Icon,
  to,
  href,
  disabled,
  children,
  ...props
}) {
  const className = [styles.button, styles[variant], full && styles.full].filter(Boolean).join(' ');
  const content = (
    <>
      {Icon && <Icon size={20} aria-hidden="true" />}
      <span>{children}</span>
    </>
  );

  if (to) {
    return (
      <Link to={to} className={className} {...props}>
        {content}
      </Link>
    );
  }

  if (href) {
    return (
      <a href={href} className={className} {...props}>
        {content}
      </a>
    );
  }

  return (
    <button
      type="button"
      className={className}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      {...props}
    >
      {content}
    </button>
  );
}
