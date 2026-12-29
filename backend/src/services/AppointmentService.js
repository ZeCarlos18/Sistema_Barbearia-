const Appointment = require('../models/Appointment');
const Service = require('../models/Service');
const User = require('../models/User');
const AvailabilityService = require('./AvailabilityService');
const { withAgenda } = require('./withAgenda');
const AppError = require('../utils/AppError');
const { isDate, isId, isTime } = require('../utils/validation');

const CLIENT_NAME = /^[A-Za-zÀ-ÖØ-öø-ÿ\s]+$/;

/** Nome e telefone de um cliente sem cadastro. Telefone fora do padrão é ignorado. */
function parseNewClient({ clientName, clientPhone }) {
  const name = typeof clientName === 'string' ? clientName.trim() : '';
  if (!name) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Informe o cliente por um cadastro existente (clientId) ou pelo nome.');
  }
  if (!CLIENT_NAME.test(name)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Nome do cliente inválido: utilize apenas letras e espaços.');
  }

  const phone = String(clientPhone ?? '').replace(/\D/g, '');
  return { name, phone: /^\d{10,11}$/.test(phone) ? phone : null };
}

class AppointmentService {
  /** Confere os campos de um pedido de horário e devolve o serviço escolhido. */
  static async validateRequest({ barberId, serviceId, date, time }) {
    if (!isId(barberId) || !isId(serviceId) || !isDate(date) || !isTime(time)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Informe barbeiro, serviço, data e horário válidos.');
    }

    const service = await Service.findById(serviceId);
    if (!service) throw new AppError(404, 'NOT_FOUND', 'Serviço não encontrado.');

    const [year, month, day] = date.split('-').map(Number);
    const [hour, minute] = time.split(':').map(Number);
    if (new Date(year, month - 1, day, hour, minute) <= new Date()) {
      throw new AppError(400, 'PAST_TIME', 'Não é possível agendar em um horário passado.');
    }

    return service;
  }

  /**
   * Marcar um horário livre. Todo agendamento novo passa por aqui
   * @param {Object} booking - {userId, barberId, service, date, time, ignoreOfferId}
   * @param {Object} connection - Conexão de withAgenda, com a agenda do barbeiro reservada
   */
  static async book({ userId, barberId, service, date, time, ignoreOfferId }, connection) {
    await AvailabilityService.assertAvailable(
      { barberId, date, time, duration: service.duration, ignoreOfferId },
      connection
    );

    return Appointment.create({ userId, barberId, service, date, time }, connection);
  }

  /** Agendamento feito pelo próprio cliente. */
  static async createForClient({ userId, barberId, serviceId, date, time }) {
    const service = await this.validateRequest({ barberId, serviceId, date, time });

    return withAgenda([barberId, userId], async (connection) => {
      // O cliente pode ter vários agendamentos no dia, mas não dois no mesmo horário
      const sameDay = await Appointment.findByUserAndDate(userId, date, connection);
      if (sameDay.some((apt) => apt.time.startsWith(time) && apt.status !== 'cancelled')) {
        throw new AppError(409, 'SLOT_TAKEN', 'Você já tem um agendamento marcado para este mesmo horário.');
      }

      return this.book({ userId, barberId, service, date, time }, connection);
    });
  }

  /** Registro feito pelo barbeiro ou pelo chefe (RF26), para um cliente com ou sem cadastro. */
  static async createManual({ barberId, serviceId, date, time, clientId, clientName, clientPhone }) {
    const service = await this.validateRequest({ barberId, serviceId, date, time });

    const registered = clientId ? await User.findById(clientId) : null;
    if (clientId && !registered) {
      throw new AppError(404, 'NOT_FOUND', 'Cliente informado não encontrado.');
    }
    const newClient = clientId ? null : parseNewClient({ clientName, clientPhone });

    return withAgenda(registered ? [barberId, registered.id] : [barberId], async (connection) => {
      const client = registered || (await User.findOrCreateClient(newClient, connection)).user;
      const appointment = await this.book({ userId: client.id, barberId, service, date, time }, connection);

      return { ...appointment, client: { id: client.id, name: client.name, phone: client.phone } };
    });
  }
}

module.exports = AppointmentService;
