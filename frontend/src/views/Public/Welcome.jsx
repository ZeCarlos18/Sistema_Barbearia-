import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import heroImage from '../../assets/hero-barbeiro.webp';
import Brand from '../../components/Brand';
import Button from '../../components/ui/Button';
import styles from './Public.module.css';

export default function Welcome() {
  useEffect(() => {
    document.title = 'Barber Pro | Agende seu horário na barbearia';
  }, []);

  return (
    <main className={styles.welcome}>
      <img
        className={styles.welcomePhoto}
        src={heroImage}
        alt="Cliente com o corte recém-feito, na cadeira da barbearia"
        fetchPriority="high"
      />
      <div className={styles.welcomeText}>
        <Brand large />
        <h1>Seu horário marcado, sem fila e sem ligação</h1>
        <p className={styles.lead}>
          Escolha o serviço, o barbeiro e a hora. Se o horário já estiver ocupado, entre na lista de
          espera e receba o aviso quando abrir uma vaga.
        </p>
        <div className={styles.welcomeActions}>
          <Button to="/register">Criar conta</Button>
          <Button to="/login" variant="secondary">
            Entrar
          </Button>
        </div>
        <Link className={styles.privacy} to="/privacidade">
          Como usamos seus dados
        </Link>
      </div>
    </main>
  );
}
