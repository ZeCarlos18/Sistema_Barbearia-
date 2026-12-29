import { formatTime } from '../utils/dateUtils';
import { formatDuration, formatPhone, formatPrice } from '../utils/format';
import { endTime, isOpen, visitState } from '../utils/schedule';
import AppointmentActions from './AppointmentActions/AppointmentActions';
import DetailList from './ui/DetailList';
import Modal from './ui/Modal';
import StatusBadge from './ui/StatusBadge';

/** Um atendimento visto pela barbearia, com o que dá para fazer com ele agora. */
export default function AppointmentDialog({ appointment, onChange, onClose }) {
  const { service_duration: duration, user_phone: phone } = appointment;
  const start = formatTime(appointment.time);
  const until = duration && formatTime(endTime(appointment.time, duration));

  return (
    <Modal
      title={appointment.user_name}
      onClose={onClose}
      footer={isOpen(appointment) && <AppointmentActions appointment={appointment} onChange={onChange} />}
    >
      <div>
        <StatusBadge status={visitState(appointment) === 'now' ? 'now' : appointment.status} />
      </div>
      <DetailList
        items={[
          ['Horário', until ? `${start} às ${until}` : start],
          [
            'Serviço',
            duration ? `${appointment.service_name}, ${formatDuration(duration)}` : appointment.service_name,
          ],
          ['Valor', formatPrice(appointment.price)],
          ...(phone ? [['Celular', formatPhone(phone)]] : []),
        ]}
      />
    </Modal>
  );
}
