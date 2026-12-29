import styles from './IconButton.module.css';

/** Botão só com ícone: o rótulo é obrigatório e vira o nome acessível e a dica. */
export default function IconButton({ icon: Icon, label, size = 20, ...props }) {
  return (
    <button type="button" className={styles.button} aria-label={label} title={label} {...props}>
      <Icon size={size} aria-hidden="true" />
    </button>
  );
}
