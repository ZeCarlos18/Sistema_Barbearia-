import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import Brand from '../../components/Brand';
import { FEATURES, isEnabled } from '../../config/features';
import styles from './Public.module.css';

export default function Privacy() {
  useEffect(() => {
    document.title = 'Privacidade | Barber Pro';
  }, []);

  return (
    <>
      <header className={styles.bar}>
        <Link to="/" aria-label="Barber Pro, início">
          <Brand />
        </Link>
      </header>
      <main className={styles.article}>
        <h1>Como tratamos seus dados</h1>

        <h2>O que guardamos</h2>
        <ul>
          <li>Nome, e-mail e celular, informados por você no cadastro.</li>
          <li>Seus horários marcados, concluídos e cancelados, com serviço, barbeiro e valor.</li>
          <li>As listas de espera em que você entrou e os avisos que recebeu.</li>
          <li>Sua senha, guardada de forma embaralhada: ninguém da barbearia consegue lê-la.</li>
        </ul>

        <h2>Para que usamos</h2>
        <p>
          Para marcar seus horários, avisar sobre mudanças e chamar você quando abre uma vaga na lista de
          espera. O barbeiro que vai atender vê seu nome, seu celular e o serviço escolhido.
        </p>

        <h2>O que fica no seu aparelho</h2>
        <p>
          O navegador guarda os dados da sua sessão para você não precisar entrar a cada página. Eles são
          apagados quando você sai. Não usamos rastreadores de publicidade.
        </p>

        <h2>O que você pode fazer</h2>
        <ul>
          <li>Corrigir nome, e-mail e celular na tela Perfil.</li>
          {isEnabled(FEATURES.account) ? (
            <li>Baixar uma cópia dos seus dados ou excluir a conta na tela Perfil.</li>
          ) : (
            <li>Pedir uma cópia dos seus dados ou a exclusão da conta à barbearia.</li>
          )}
          <li>
            Tirar um horário antigo do seu histórico. Ele só deixa de aparecer para você: a barbearia
            mantém o registro do atendimento.
          </li>
        </ul>
      </main>
    </>
  );
}
