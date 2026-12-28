import Button from './Button';
import Notice from './Notice';
import styles from './States.module.css';

export function EmptyState({ title, children, action }) {
  return (
    <div className={styles.empty}>
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

export function Loading({ label = 'Carregando', rows = 3 }) {
  return (
    <div className={styles.loading} role="status">
      <span className="visually-hidden">{label}</span>
      {Array.from({ length: rows }, (_, index) => (
        <span key={index} className={styles.bone} />
      ))}
    </div>
  );
}

/** Falha ao carregar nunca aparece como lista vazia. */
export function LoadError({ error, onRetry }) {
  return (
    <Notice
      tone="danger"
      action={
        <Button variant="secondary" onClick={onRetry}>
          Tentar de novo
        </Button>
      }
    >
      Não foi possível carregar. {error.message}
    </Notice>
  );
}

/** Escolhe entre carregando, erro e conteúdo a partir do resultado de useAsync. */
export function AsyncView({ state, rows, children }) {
  if (state.error) return <LoadError error={state.error} onRetry={state.reload} />;
  if (state.data === null) return <Loading rows={rows} />;
  return children(state.data);
}
