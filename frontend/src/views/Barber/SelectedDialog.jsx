import { FiPlus } from 'react-icons/fi';
import AppointmentDialog from '../../components/AppointmentDialog';
import Button from '../../components/ui/Button';
import Modal, { ConfirmDialog } from '../../components/ui/Modal';
import Notice from '../../components/ui/Notice';
import useSubmit from '../../hooks/useSubmit';
import { createBlock, removeBlock } from '../../services/availabilityService';
import { formatLongDay, formatTime, toDay } from '../../utils/dateUtils';
import { endTime } from '../../utils/schedule';

function blockDetails(block) {
  const oneDay = toDay(block.start_date) === toDay(block.end_date);
  const days = oneDay
    ? formatLongDay(block.start_date)
    : `${formatLongDay(block.start_date)} até ${formatLongDay(block.end_date).toLowerCase()}`;
  if (!block.start_time) return `${days}, o dia todo`;
  // A API bloqueia também a meia hora que começa na hora final.
  const end = formatTime(endTime(block.end_time, 30));
  return `${days}, das ${formatTime(block.start_time)} às ${end}`;
}

function SlotDialog({ barberId, date, time, next, onDone, onClose }) {
  const { submit, pending, error } = useSubmit(async () => {
    await createBlock({
      barberId,
      startDate: date,
      endDate: date,
      startTime: time,
      endTime: time,
      reason: 'Horário bloqueado',
      action: 'maintenance_warning',
    });
    onDone();
  });

  return (
    <Modal
      title={`${formatTime(time)} está livre`}
      onClose={onClose}
      footer={
        <>
          <Button
            full
            icon={FiPlus}
            to={`/bookings/new?barber=${barberId}&date=${date}&time=${time}`}
          >
            Agendar cliente
          </Button>
          <Button full variant="secondary" pending={pending} onClick={submit}>
            Bloquear horário
          </Button>
        </>
      }
    >
      <p>
        {formatLongDay(date)}.{' '}
        {next ? `O próximo cliente é às ${formatTime(next.time)}.` : 'Não há mais clientes depois.'}
      </p>
      {error && <Notice tone="danger">{error}</Notice>}
    </Modal>
  );
}

/** As janelas que abrem ao tocar num item do dia. */
export default function SelectedDialog({ selected, barberId, date, items, onFinish, onClose }) {
  if (selected.appointment) {
    return (
      <AppointmentDialog
        appointment={selected.appointment}
        onChange={() => onFinish()}
        onClose={onClose}
      />
    );
  }
  if (selected.block) {
    return (
      <ConfirmDialog
        title="Reabrir horário?"
        confirmLabel="Reabrir horário"
        onClose={onClose}
        onConfirm={async () => {
          await removeBlock(selected.block.id);
          onFinish('Horário reaberto.');
        }}
      >
        <p>
          Remove o bloqueio inteiro: {blockDetails(selected.block)}. Agendamentos que ele cancelou não
          voltam.
        </p>
      </ConfirmDialog>
    );
  }
  return (
    <SlotDialog
      barberId={barberId}
      date={date}
      time={selected.time}
      next={items.find((item) => item.kind === 'visit' && item.time > selected.time)}
      onDone={() => onFinish(`Horário das ${formatTime(selected.time)} bloqueado.`)}
      onClose={onClose}
    />
  );
}

