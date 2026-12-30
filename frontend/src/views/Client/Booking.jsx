import { useCallback, useEffect, useRef, useState } from 'react';
import { FiChevronRight } from 'react-icons/fi';
import { useSearchParams } from 'react-router-dom';
import Brand from '../../components/Brand';
import DayPicker from '../../components/DayPicker/DayPicker';
import PageHeader from '../../components/PageHeader';
import QueueTicket from '../../components/QueueTicket/QueueTicket';
import DaySlots from '../../components/SlotGrid/DaySlots';
import Avatar from '../../components/ui/Avatar';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import Notice from '../../components/ui/Notice';
import { AsyncView, EmptyState } from '../../components/ui/States';
import Ticket, { TicketTime } from '../../components/ui/Ticket';
import useAsync from '../../hooks/useAsync';
import useSubmit from '../../hooks/useSubmit';
import useWide from '../../hooks/useWide';
import { createAppointment } from '../../services/appointmentService';
import { getWorkingHours } from '../../services/availabilityService';
import { getBarbers, getServices } from '../../services/bookingService';
import { joinWaitlist } from '../../services/waitlistService';
import {
  formatLongDay,
  formatRelativeDay,
  formatTicketDay,
  formatTime,
  isPast,
  todayISO,
} from '../../utils/dateUtils';
import { firstName, formatDuration, formatPrice, plural } from '../../utils/format';
import { endTime, firstOpenDay, isWorkingDay } from '../../utils/schedule';
import { MAX_SERVICES, combineServices, pickServices, readIds } from '../../utils/services';
import BookingSteps from './BookingSteps';
import styles from './Booking.module.css';

/** A API responde 400 quando o horário não está ocupado: é um bloqueio, que não tem fila. */
const BLOCKED_SLOT_STATUS = 400;

const CANCEL_RULE = 'Você pode cancelar pelo aplicativo até 24 h antes.';

/** O que está marcado até agora, sempre à vista. O leitor de tela anuncia cada mudança. */
function Total({ chosen, onContinue }) {
  const { duration, price } = combineServices(chosen);
  return (
    <div className={styles.total}>
      <p aria-live="polite">
        {chosen.length === 0 ? (
          <span>Marque um ou mais serviços.</span>
        ) : (
          <>
            <span>{plural(chosen.length, 'serviço', 'serviços')}</span>
            <strong>
              <span>{formatPrice(price)}</span> <i>{formatDuration(duration)}</i>
            </strong>
          </>
        )}
      </p>
      <Button disabled={chosen.length === 0} onClick={onContinue}>
        Continuar
      </Button>
    </div>
  );
}

function ServiceStep({ services, initial, onContinue }) {
  const [ids, setIds] = useState(() => pickServices(services, initial).map(({ id }) => String(id)));
  if (services.length === 0) {
    return <EmptyState title="Nenhum serviço cadastrado">Fale com a barbearia para agendar.</EmptyState>;
  }
  return (
    <>
      <ul className={styles.options}>
        {services.map((service) => {
          const id = String(service.id);
          const checked = ids.includes(id);
          return (
            <li key={id}>
              <label className={styles.service}>
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={!checked && ids.length >= MAX_SERVICES}
                  onChange={() => setIds(checked ? ids.filter((item) => item !== id) : [...ids, id])}
                />
                <span className={styles.serviceText}>
                  <strong>{service.name}</strong>
                  {service.description && <span>{service.description}</span>}
                </span>
                <span className={styles.price}>
                  <strong>{formatPrice(service.price)}</strong>
                  <span>{formatDuration(service.duration)}</span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      <Total chosen={pickServices(services, ids)} onContinue={() => onContinue(ids.join(','))} />
    </>
  );
}

function BarberStep({ barbers, onSelect }) {
  if (barbers.length === 0) {
    return <EmptyState title="Nenhum barbeiro disponível">Fale com a barbearia para agendar.</EmptyState>;
  }
  return (
    <ul className={styles.options}>
      {barbers.map((barber) => (
        <li key={barber.id}>
          <button type="button" className={styles.barber} onClick={() => onSelect(barber.id)}>
            <Avatar name={barber.name} photoUrl={barber.photoUrl} size={96} />
            <strong>{barber.name}</strong>
            <FiChevronRight size={26} strokeWidth={2.5} aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul>
  );
}

/** O que já foi escolhido, ao lado do calendário. No celular, quem mostra isso é o bilhete. */
function Summary({ service, barber, onChangeService, onChangeBarber }) {
  return (
    <dl className={styles.summary}>
      <div>
        <dt>
          {service.ids.length > 1 ? 'Serviços' : 'Serviço'}
          <Button variant="link" aria-label="Trocar serviços" onClick={onChangeService}>
            Trocar
          </Button>
        </dt>
        <dd>{service.name}</dd>
      </div>
      <div>
        <dt>
          Barbeiro
          <Button variant="link" aria-label="Trocar barbeiro" onClick={onChangeBarber}>
            Trocar
          </Button>
        </dt>
        <dd>{barber.name}</dd>
      </div>
      <div>
        <dt>Duração e valor</dt>
        <dd>
          {formatDuration(service.duration)}, {formatPrice(service.price)}
        </dd>
      </div>
    </dl>
  );
}

/** Confere e confirma na mesma tela da escolha: trocar de hora é só tocar em outra. */
function ConfirmTicket({ service, barber, date, time, onDone, onChangeTime }) {
  const wide = useWide();
  const ref = useRef(null);
  const { submit, pending, error } = useSubmit(async () => {
    await createAppointment({ barberId: barber.id, serviceIds: service.ids, date, time });
    onDone();
  });

  useEffect(() => {
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    ref.current.scrollIntoView?.({ block: 'nearest', behavior: still ? 'auto' : 'smooth' });
  }, [date, time]);

  const until = `até ${formatTime(endTime(time, service.duration))}`;
  const confirm = (
    <Button full variant="confirm" pending={pending} onClick={submit}>
      Confirmar agendamento
    </Button>
  );

  return (
    <div ref={ref} className={styles.confirm}>
      <Ticket
        as="section"
        side
        stub={
          wide ? (
            <div className={styles.stub}>
              <h3>
                {formatRelativeDay(date)}, {until}
              </h3>
              <p className={styles.rule}>{CANCEL_RULE}</p>
              {confirm}
            </div>
          ) : (
            <div className={styles.stub}>
              <div className={styles.line}>
                <h3>{service.name}</h3>
                <strong className={styles.bigPrice}>{formatPrice(service.price)}</strong>
              </div>
              <p>
                com {barber.name}, {until}
              </p>
              {confirm}
              <p className={styles.rule}>{CANCEL_RULE}</p>
            </div>
          )
        }
      >
        <div className={styles.line}>
          <h2>Seu bilhete</h2>
          {!wide && <span>{formatTicketDay(date)}</span>}
        </div>
        <TicketTime max={164}>{formatTime(time)}</TicketTime>
      </Ticket>
      {error && (
        <Notice
          tone="danger"
          action={
            <Button variant="secondary" onClick={onChangeTime}>
              Escolher outro horário
            </Button>
          }
        >
          {error}
        </Notice>
      )}
    </div>
  );
}

function TimeStep({
  barber,
  service,
  date: chosenDate,
  time,
  onChoose,
  onEditServices,
  onWaitlist,
  onShort,
  onDone,
}) {
  const [refresh, setRefresh] = useState(0);
  const load = useCallback(() => getWorkingHours(barber.id), [barber.id]);
  const state = useAsync(load);

  return (
    <div className={styles.when}>
      <Summary
        service={service}
        barber={barber}
        onChangeService={onEditServices}
        onChangeBarber={() => onChoose({ barber: '', time: '' })}
      />
      <AsyncView state={state}>
        {(hours) => {
          const date = chosenDate || firstOpenDay(hours);
          return (
            <>
              <div className={styles.calendar}>
                <DayPicker
                  wideMonth
                  value={date}
                  min={todayISO()}
                  isClosed={(day) => !isWorkingDay(hours, day)}
                  onChange={(day) => onChoose({ date: day, time: '' })}
                />
              </div>
              <div className={styles.slots}>
                <section>
                  <h2>{formatLongDay(date)}</h2>
                  <DaySlots
                    key={refresh}
                    barberId={barber.id}
                    serviceIds={service.ids.join(',')}
                    date={date}
                    hours={hours}
                    value={time}
                    onSelect={(chosen) => onChoose({ date, time: chosen })}
                    onWaitlist={(chosen) => onWaitlist({ date, time: chosen })}
                    onShort={(slot) => onShort({ ...slot, date })}
                  />
                </section>
                {time && (
                  <ConfirmTicket
                    service={service}
                    barber={barber}
                    date={date}
                    time={time}
                    onDone={onDone}
                    onChangeTime={() => {
                      onChoose({ time: '' });
                      setRefresh((current) => current + 1);
                    }}
                  />
                )}
              </div>
            </>
          );
        }}
      </AsyncView>
    </div>
  );
}

function WaitlistDialog({ service, barber, date, time, onClose }) {
  const [entry, setEntry] = useState(null);
  const { submit, pending, error } = useSubmit(async () => {
    try {
      setEntry(await joinWaitlist({ barberId: barber.id, serviceIds: service.ids, date, time }));
    } catch (cause) {
      if (cause.status !== BLOCKED_SLOT_STATUS) throw cause;
      throw new Error('O barbeiro não atende neste horário, por isso ele não tem fila de espera.', {
        cause,
      });
    }
  });
  const when = `${formatRelativeDay(date)} às ${formatTime(time)}`;

  if (entry) {
    return (
      <Modal
        title="Você está na fila"
        onClose={onClose}
        footer={
          <>
            <Button full to="/home">
              Ir para o início
            </Button>
            <Button full variant="secondary" onClick={onClose}>
              Ver outros horários
            </Button>
          </>
        }
      >
        <QueueTicket large position={entry.position} title={when}>
          com {barber.name}
        </QueueTicket>
        <p>
          {entry.position === 1 && 'Você é o primeiro. '}
          {entry.position > 1 && `Você é o nº ${entry.position}. `}
          Se a vaga abrir, o aviso aparece na tela de início e no sino.
        </p>
      </Modal>
    );
  }

  return (
    <Modal
      title="Este horário está ocupado"
      onClose={onClose}
      footer={
        <>
          <Button full pending={pending} onClick={submit}>
            Entrar na fila de espera
          </Button>
          <Button full variant="secondary" onClick={onClose}>
            Ver outros horários
          </Button>
        </>
      }
    >
      <p>
        Entre na fila de espera para {service.name} com {firstName(barber.name)},{' '}
        {when.toLowerCase()}. Se alguém cancelar, você recebe um aviso e decide se quer a vaga.
      </p>
      {error && <Notice tone="danger">{error}</Notice>}
    </Modal>
  );
}

/** O barbeiro está livre nessa hora, mas o próximo cliente chega antes de tudo terminar. */
function ShortDialog({ service, barber, slot, onEditServices, onWaitlist, onClose }) {
  const free = `${formatDuration(slot.freeMinutes)} ${slot.freeMinutes === 60 ? 'livre' : 'livres'}`;
  return (
    <Modal
      title={`Não dá tempo às ${formatTime(slot.time)}`}
      onClose={onClose}
      footer={
        <>
          <Button full onClick={onClose}>
            Ver outros horários
          </Button>
          <Button full variant="secondary" onClick={onEditServices}>
            Mudar serviços
          </Button>
          {slot.status === 'occupied' && (
            <Button variant="link" onClick={onWaitlist}>
              Entrar na fila de espera
            </Button>
          )}
        </>
      }
    >
      <p>
        Às {formatTime(slot.time)}, {firstName(barber.name)} tem {free}, e {service.name} leva{' '}
        {formatDuration(service.duration)}.
      </p>
      <div className={styles.fit} aria-hidden="true">
        <span style={{ width: `${(slot.freeMinutes / service.duration) * 100}%` }}>{free}</span>
        <span>faltam {formatDuration(service.duration - slot.freeMinutes)}</span>
      </div>
    </Modal>
  );
}

function Success({ service, barber, date, time }) {
  return (
    <div className={styles.success}>
      <div className={styles.logo}>
        <Brand />
      </div>
      <PageHeader title="Horário confirmado" />
      <Ticket
        as="section"
        side
        stub={
          <div className={styles.stub}>
            <h3>{service.name}</h3>
            <p>
              com {barber.name}, até {formatTime(endTime(time, service.duration))}
            </p>
            <p className={styles.rule}>{CANCEL_RULE}</p>
          </div>
        }
      >
        <div className={styles.line}>
          <strong>{formatTicketDay(date)}</strong>
          <strong>{formatPrice(service.price)}</strong>
        </div>
        <TicketTime max={210}>{formatTime(time)}</TicketTime>
      </Ticket>
      <div className={styles.successActions}>
        <Button full to="/appointments">
          Ver meus horários
        </Button>
        <Button full to="/home" variant="secondary">
          Voltar ao início
        </Button>
      </div>
    </div>
  );
}

const STEPS = [
  { title: 'Escolha os serviços', label: 'Serviços' },
  { title: 'Escolha o barbeiro', label: 'Barbeiro' },
  { title: 'Escolha o dia e a hora', label: 'Horário' },
];

/** As escolhas ficam na URL: o botão voltar do navegador volta uma etapa. */
export default function Booking() {
  const [params, setParams] = useSearchParams();
  const [occupied, setOccupied] = useState(null);
  const [short, setShort] = useState(null);
  const [booked, setBooked] = useState(null);

  const load = useCallback(async () => {
    const [services, barbers] = await Promise.all([getServices(), getBarbers()]);
    return { services, barbers };
  }, []);
  const catalog = useAsync(load);

  const date = params.get('date') || '';
  const requestedTime = params.get('time') || '';
  const time = date && requestedTime && !isPast(date, requestedTime) ? requestedTime : '';

  function withChanges(changes) {
    const next = new URLSearchParams(params);
    Object.entries(changes).forEach(([key, value]) =>
      value ? next.set(key, value) : next.delete(key),
    );
    return next;
  }

  function choose(changes) {
    // Dia e hora ficam na mesma tela: trocar um deles não cria uma etapa nova no histórico.
    const sameStep = !('service' in changes || 'barber' in changes || 'edit' in changes);
    setParams(withChanges(changes), { replace: sameStep });
    if (!sameStep) window.scrollTo(0, 0);
  }

  // Só vale para o endereço em que foi feito: "Agendar" no menu começa outro do zero.
  if (booked?.search === params.toString()) return <Success {...booked} />;

  return (
    <AsyncView state={catalog}>
      {({ services, barbers }) => {
        const ids = readIds(params.get('service'));
        const chosen = pickServices(services, ids);
        // Se um deles saiu da lista, volta à escolha em vez de marcar menos do que a pessoa pediu.
        const complete = ids.length > 0 && chosen.length === ids.length && !params.get('edit');
        const service = complete ? combineServices(chosen) : null;
        const editServices = () => {
          setShort(null);
          choose({ edit: 'service', time: '' });
        };
        const barber = barbers.find((item) => String(item.id) === params.get('barber'));
        const step = [service, barber].findIndex((choice) => !choice);
        const current = step === -1 ? 2 : step;
        const back = [
          { to: '/home', label: 'Início' },
          { to: `/booking?${withChanges({ edit: 'service', time: '' })}`, label: 'Serviços' },
          { to: `/booking?${withChanges({ barber: '', time: '' })}`, label: 'Barbeiro' },
        ];

        return (
          <>
            <PageHeader title={STEPS[current].title} back={back[current]} compact={current === 2} />
            {current < 2 && (
              <BookingSteps
                current={current}
                choices={STEPS.map(({ label }, index) => ({
                  label,
                  value: [service, barber][index]?.name,
                  onEdit: editServices,
                }))}
              />
            )}
            {current === 0 && (
              <ServiceStep
                services={services}
                initial={ids}
                onContinue={(value) => choose({ service: value, edit: '' })}
              />
            )}
            {current === 1 && <BarberStep barbers={barbers} onSelect={(id) => choose({ barber: id })} />}
            {current === 2 && (
              <TimeStep
                service={service}
                barber={barber}
                date={date}
                time={time}
                onChoose={choose}
                onEditServices={editServices}
                onWaitlist={setOccupied}
                onShort={setShort}
                onDone={() => {
                  setBooked({ service, barber, date, time, search: params.toString() });
                  window.scrollTo(0, 0);
                }}
              />
            )}
            {short && service && barber && (
              <ShortDialog
                service={service}
                barber={barber}
                slot={short}
                onEditServices={editServices}
                onWaitlist={() => {
                  setOccupied({ date: short.date, time: short.time });
                  setShort(null);
                }}
                onClose={() => setShort(null)}
              />
            )}
            {occupied && service && barber && (
              <WaitlistDialog
                service={service}
                barber={barber}
                {...occupied}
                onClose={() => setOccupied(null)}
              />
            )}
          </>
        );
      }}
    </AsyncView>
  );
}
