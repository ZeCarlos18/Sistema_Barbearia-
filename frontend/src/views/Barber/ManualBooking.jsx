import { useCallback, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import BarberSelect from '../../components/BarberSelect';
import DayPicker from '../../components/DayPicker/DayPicker';
import PageHeader from '../../components/PageHeader';
import DaySlots from '../../components/SlotGrid/DaySlots';
import Button from '../../components/ui/Button';
import { SelectField, TextField } from '../../components/ui/Field';
import Notice from '../../components/ui/Notice';
import { AsyncView, EmptyState } from '../../components/ui/States';
import { useToast } from '../../components/ui/toastContext';
import useAsync from '../../hooks/useAsync';
import useSubmit from '../../hooks/useSubmit';
import { createManualAppointment } from '../../services/appointmentService';
import { getWorkingHours } from '../../services/availabilityService';
import { getServices } from '../../services/bookingService';
import { formatLongDay, formatRelativeDay, todayISO } from '../../utils/dateUtils';
import { formatMoney, formatPhone, isValidPhone, onlyDigits } from '../../utils/format';
import { firstOpenDay, isWorkingDay } from '../../utils/schedule';
import { getStoredUser } from '../../utils/session';
import styles from './Barber.module.css';

const ONLY_LETTERS = /^[\p{L}\s]+$/u;

function validate({ barberId, serviceId, time, name, phone }) {
  const errors = {};
  if (!barberId) errors.barberId = 'Selecione o barbeiro.';
  if (!serviceId) errors.serviceId = 'Selecione o serviço.';
  if (!time) errors.time = 'Escolha um horário livre.';
  if (!name.trim()) errors.name = 'Digite o nome do cliente.';
  else if (!ONLY_LETTERS.test(name.trim())) errors.name = 'Use só letras e espaços.';
  if (phone && !isValidPhone(phone)) errors.phone = 'Digite o DDD e o número, com 10 ou 11 dígitos.';
  return errors;
}

function TimePicker({ barberId, serviceId, date: chosenDate, time, refresh, onDate, onTime }) {
  const load = useCallback(() => getWorkingHours(barberId), [barberId]);
  const state = useAsync(load);
  return (
    <AsyncView state={state}>
      {(hours) => {
        const date = chosenDate || firstOpenDay(hours);
        return (
          <>
            <DayPicker
              value={date}
              min={todayISO()}
              isClosed={(day) => !isWorkingDay(hours, day)}
              onChange={onDate}
            />
            <h3>{formatLongDay(date)}</h3>
            <DaySlots
              key={refresh}
              barberId={barberId}
              serviceId={serviceId}
              date={date}
              hours={hours}
              value={time}
              onSelect={(slot) => onTime({ date, time: slot })}
            />
          </>
        );
      }}
    </AsyncView>
  );
}

export default function ManualBooking() {
  const navigate = useNavigate();
  const toast = useToast();
  const user = getStoredUser();
  const isChief = user.role === 'admin';
  const [params] = useSearchParams();
  const services = useAsync(getServices);
  const [refresh, setRefresh] = useState(0);
  const [errors, setErrors] = useState({});
  const [form, setForm] = useState({
    barberId: isChief ? params.get('barber') || '' : String(user.id),
    serviceId: '',
    date: params.get('date') || '',
    time: params.get('time') || '',
    name: '',
    phone: '',
  });

  function change(changes) {
    setForm((current) => ({ ...current, ...changes }));
    setErrors((current) => ({
      ...current,
      ...Object.fromEntries(Object.keys(changes).map((key) => [key, undefined])),
    }));
  }

  const { submit, pending, error } = useSubmit(async () => {
    try {
      const { client } = await createManualAppointment({
        barberId: form.barberId,
        serviceId: form.serviceId,
        date: form.date,
        time: form.time,
        clientName: form.name.trim(),
        clientPhone: onlyDigits(form.phone) || undefined,
      });
      // Um telefone já cadastrado usa o nome da conta que existe.
      toast(`${client?.name || form.name.trim()}: ${formatRelativeDay(form.date).toLowerCase()} às ${form.time}.`);
      navigate(`/agenda?date=${form.date}${isChief ? `&barber=${form.barberId}` : ''}`);
    } catch (failure) {
      if (failure.status === 409) {
        change({ time: '' });
        setRefresh((current) => current + 1);
      }
      throw failure;
    }
  });

  function handleSubmit(event) {
    event.preventDefault();
    const found = validate(form);
    setErrors(found);
    if (Object.keys(found).length === 0) submit();
  }

  return (
    <>
      <PageHeader
        title="Agendar cliente"
        description="Para quem ligou ou chegou no balcão."
        back={{ to: '/agenda', label: 'Agenda' }}
      />
      <form className={styles.manual} onSubmit={handleSubmit} noValidate>
        <div className={styles.manualFields}>
          {isChief && (
            <BarberSelect
              value={form.barberId}
              error={errors.barberId}
              onChange={(barberId) => change({ barberId, date: '', time: '' })}
            />
          )}
          <AsyncView state={services} rows={1}>
            {(items) => (
              <SelectField
                label="Serviço"
                value={form.serviceId}
                error={errors.serviceId}
                onChange={(event) => change({ serviceId: event.target.value })}
              >
                <option value="">Selecione o serviço</option>
                {items.map((service) => (
                  <option key={service.id} value={service.id}>
                    {service.name}, {formatMoney(service.price)}
                  </option>
                ))}
              </SelectField>
            )}
          </AsyncView>
          <TextField
            label="Nome do cliente"
            autoComplete="off"
            value={form.name}
            error={errors.name}
            onChange={(event) => change({ name: event.target.value })}
          />
          <TextField
            label="Celular com DDD (opcional)"
            type="tel"
            inputMode="numeric"
            autoComplete="off"
            placeholder="(11) 98888-8888"
            hint="Se o número já tiver cadastro, o horário vai para a conta dessa pessoa."
            value={form.phone}
            error={errors.phone}
            onChange={(event) => change({ phone: formatPhone(event.target.value) })}
          />
        </div>

        <fieldset className={styles.manualTime}>
          <legend>Dia e horário</legend>
          {form.barberId ? (
            <TimePicker
              barberId={form.barberId}
              serviceId={form.serviceId}
              date={form.date}
              time={form.time}
              refresh={refresh}
              onDate={(date) => change({ date, time: '' })}
              onTime={change}
            />
          ) : (
            <EmptyState title="Escolha o barbeiro primeiro">
              Os horários livres dele aparecem aqui.
            </EmptyState>
          )}
          {errors.time && <Notice tone="danger">{errors.time}</Notice>}
        </fieldset>

        <div className={styles.manualSubmit}>
          {error && <Notice tone="danger">{error}</Notice>}
          <Button type="submit" full pending={pending}>
            {form.time
              ? `Agendar para ${formatRelativeDay(form.date).toLowerCase()}, ${form.time}`
              : 'Agendar cliente'}
          </Button>
        </div>
      </form>
    </>
  );
}
