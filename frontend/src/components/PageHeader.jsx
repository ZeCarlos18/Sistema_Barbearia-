import { useEffect } from 'react';
import { FiChevronLeft } from 'react-icons/fi';
import { Link } from 'react-router-dom';
import styles from './PageHeader.module.css';

/**
 * Título da página (também o da aba), com volta opcional e ações à direita.
 * `hidden`: o título fica só para o leitor de tela e a aba do navegador.
 * `media`: foto ao lado do título.
 * `compact`: no celular o título vira a legenda da volta, para sobrar espaço.
 */
export default function PageHeader({
  title,
  description,
  back,
  media,
  actions,
  compact = false,
  hidden = false,
}) {
  useEffect(() => {
    document.title = `${title} | Barber Pro`;
  }, [title]);

  const classes = [styles.header, back && styles.inner, compact && styles.compact];

  if (hidden) return <h1 className="visually-hidden">{title}</h1>;

  return (
    <header className={classes.filter(Boolean).join(' ')}>
      <div>
        {back && (
          <Link className={styles.back} to={back.to}>
            <FiChevronLeft size={24} strokeWidth={2.5} aria-hidden="true" />
            <span>{back.label}</span>
          </Link>
        )}
        {media ? (
          <div className={styles.withMedia}>
            {media}
            <div>
              <h1>{title}</h1>
              {description && <div>{description}</div>}
            </div>
          </div>
        ) : (
          <>
            <h1>{title}</h1>
            {description && <p>{description}</p>}
          </>
        )}
      </div>
      {actions && <div className={styles.actions}>{actions}</div>}
    </header>
  );
}
