import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import Brand from '../../components/Brand';
import Button from '../../components/ui/Button';
import Ticket, { TicketTime } from '../../components/ui/Ticket';
import useWide from '../../hooks/useWide';
import styles from './Public.module.css';

/** Um texto que toma o lugar de outro quando chega a vez. O de antes só aparece na animação. */
function Turn({ before, children }) {
  return (
    <span className={styles.turn}>
      <span>{children}</span>
      <span className={styles.before}>{before}</span>
    </span>
  );
}

/** O relógio da abertura vira de 13:59 para 14:00, do último algarismo para o primeiro. */
const CLOCK = [
  { now: '1' },
  { now: '4', before: '3', order: 3 },
  { now: ':' },
  { now: '0', before: '5', order: 1 },
  { now: '0', before: '9', order: 0 },
];

function TurningClock() {
  return CLOCK.map(({ now, before, order }, index) =>
    before ? (
      <span key={index} className={styles.digit} style={{ '--order': order }}>
        <span>{now}</span>
        <span className={styles.before}>{before}</span>
      </span>
    ) : (
      now
    ),
  );
}

const YOUR_TURN = <Turn before="Falta 1 minuto">É a sua vez</Turn>;

/** Só para ilustrar como o sistema funciona: não são horários da barbearia. */
const EXAMPLE_DAY = [
  { time: '9:00', text: 'Corte social', look: 'past' },
  { time: '10:00', text: 'Corte degradê', look: 'past' },
  { time: '11:00', text: 'Barba', look: 'past' },
  { time: '14:00', text: <Turn before="Corte degradê">Agora</Turn>, look: 'yours' },
  { time: '15:00', text: 'Livre' },
  { time: '15:30', text: 'Corte degradê' },
  { time: '16:30', text: 'Corte social' },
  { time: '17:00', text: 'Barba' },
  { time: '18:00', text: 'Livre' },
];

const EXAMPLE_TURN = [
  { time: '14:00', clock: <TurningClock />, text: YOUR_TURN, look: 'yours' },
  { time: '15:00', text: 'Livre' },
];

function ExampleRoll({ slots }) {
  return (
    <ol className={styles.roll} aria-hidden="true">
      {slots.map(({ time, clock = time, text, look }) => (
        <li key={time} className={styles[look]}>
          <strong>{clock}</strong>
          {text}
        </li>
      ))}
    </ol>
  );
}

export default function Welcome() {
  const wide = useWide();

  useEffect(() => {
    document.title = 'Barber Pro | Agende seu horário na barbearia';
  }, []);

  const enter = (
    <Button full={!wide} variant="secondary" to="/login">
      Entrar
    </Button>
  );

  return (
    <div className={styles.welcome}>
      <header className={styles.bar}>
        <Brand />
        {wide && (
          <nav aria-label="Conta">
            {enter}
            <Button to="/register">Criar conta</Button>
          </nav>
        )}
      </header>

      <main className={styles.pitch}>
        <div>
          <h1>Seu horário marcado, sem fila e sem ligação</h1>
          <p>
            Escolha o serviço, o barbeiro e a hora. Se o horário já estiver ocupado, entre na lista de
            espera e receba o aviso quando abrir uma vaga.
          </p>
          {!wide && <ExampleRoll slots={EXAMPLE_TURN} />}
          <div className={styles.pitchActions}>
            <Button full={!wide} to="/register">
              Criar conta
            </Button>
            {!wide && enter}
            <Link to="/privacidade">Como usamos seus dados</Link>
          </div>
        </div>

        {wide && (
          <div className={styles.example} aria-hidden="true">
            <Ticket
              as="div"
              tone="now"
              stub={
                <div className={styles.exampleStub}>
                  <strong>Corte degradê</strong>
                  com o barbeiro que você escolher
                </div>
              }
            >
              <div className={styles.exampleMain}>
                <strong>{YOUR_TURN}</strong>
                <TicketTime max={180}>
                  <TurningClock />
                </TicketTime>
              </div>
            </Ticket>
          </div>
        )}
      </main>
      {wide && <ExampleRoll slots={EXAMPLE_DAY} />}
    </div>
  );
}
