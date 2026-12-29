import { useId, useLayoutEffect, useRef } from 'react';
import { FiX } from 'react-icons/fi';
import IconButton from './IconButton';
import Button from './Button';
import useSubmit from '../../hooks/useSubmit';
import Notice from './Notice';
import styles from './Modal.module.css';

/**
 * Janela sobre a página com o <dialog> do navegador, que já prende o foco,
 * fecha no Esc e devolve o foco a quem abriu. Monte só quando estiver aberta.
 */
export default function Modal({ title, onClose, children, footer, side = false }) {
  const ref = useRef(null);
  const titleId = useId();

  // Fecha antes de sair do DOM: é o que faz o navegador devolver o foco.
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className={side ? `${styles.dialog} ${styles.side}` : styles.dialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => event.target === ref.current && onClose()}
    >
      <div className={styles.panel}>
        <header className={styles.header}>
          <h2 id={titleId}>{title}</h2>
          <IconButton icon={FiX} label="Fechar" onClick={onClose} />
        </header>
        <div className={styles.body}>{children}</div>
        {footer && <footer className={styles.footer}>{footer}</footer>}
      </div>
    </dialog>
  );
}

/**
 * Pede confirmação antes de agir; o erro aparece na própria janela.
 * `destructive` pinta de vermelho o que não tem volta, como excluir a conta.
 */
export function ConfirmDialog({
  title,
  children,
  confirmLabel,
  cancelLabel = 'Voltar',
  destructive = false,
  onConfirm,
  onClose,
}) {
  const { submit, pending, error } = useSubmit(onConfirm);
  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button full variant={destructive ? 'destroy' : 'primary'} pending={pending} onClick={submit}>
            {confirmLabel}
          </Button>
          <Button full variant="secondary" onClick={onClose}>
            {cancelLabel}
          </Button>
        </>
      }
    >
      {children}
      {error && <Notice tone="danger">{error}</Notice>}
    </Modal>
  );
}
