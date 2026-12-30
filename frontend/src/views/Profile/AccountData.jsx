import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Button from '../../components/ui/Button';
import { PasswordField } from '../../components/ui/Field';
import { ConfirmDialog } from '../../components/ui/Modal';
import Notice from '../../components/ui/Notice';
import useSubmit from '../../hooks/useSubmit';
import { deleteAccount, exportMyData } from '../../services/userService';
import { todayISO } from '../../utils/dateUtils';
import { clearSession } from '../../utils/session';
import styles from './Profile.module.css';

function downloadJson(data) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `barber-pro-meus-dados-${todayISO()}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

/** Baixar os dados e excluir a conta (C-14). */
export default function AccountData() {
  const navigate = useNavigate();
  const [confirming, setConfirming] = useState(false);
  const [password, setPassword] = useState('');
  const download = useSubmit(async () => downloadJson(await exportMyData()));

  return (
    <>
      <div className={styles.form}>
        <div className={styles.buttons}>
          <Button variant="secondary" pending={download.pending} onClick={download.submit}>
            Baixar meus dados
          </Button>
          <Button variant="danger" onClick={() => setConfirming(true)}>
            Excluir minha conta
          </Button>
        </div>
        {download.error && <Notice tone="danger">{download.error}</Notice>}
      </div>
      {confirming && (
        <ConfirmDialog
          title="Excluir sua conta?"
          confirmLabel="Excluir minha conta"
          destructive
          onClose={() => setConfirming(false)}
          onConfirm={async () => {
            if (!password) throw new Error('Digite sua senha para confirmar.');
            await deleteAccount(password);
            clearSession();
            navigate('/login', { replace: true, state: { notice: 'Sua conta foi excluída.' } });
          }}
        >
          <p>
            Seus horários futuros são cancelados, você sai das filas de espera, e nome, e-mail e celular
            são apagados. A barbearia mantém os atendimentos passados sem a sua identificação. Não dá para
            desfazer.
          </p>
          <PasswordField
            label="Sua senha"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </ConfirmDialog>
      )}
    </>
  );
}
