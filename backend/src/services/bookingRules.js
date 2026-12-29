const Appointment = require('../models/Appointment');
const Service = require('../models/Service');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const { slotOf } = require('../utils/scheduleHelper');
const { startOf } = require('../utils/shopTime');
const { isDate, isId, isTime } = require('../utils/validation');

function assertFuture({ date, time }) {
  if (startOf({ date, time }) <= new Date()) {
    throw new AppError(400, 'PAST_TIME', 'Não é possível agendar em um horário passado.');
  }
}

/** Confere os campos de um pedido de horário e devolve o serviço escolhido. */
async function validateRequest({ barberId, serviceId, date, time }) {
  if (!isId(barberId) || !isId(serviceId) || !isDate(date) || !isTime(time)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Informe barbeiro, serviço, data e horário válidos.');
  }

  const service = await Service.findById(serviceId);
  if (!service?.active) throw new AppError(404, 'NOT_FOUND', 'Serviço não encontrado.');

  assertFuture({ date, time });
  return service;
}

/**
 * O cliente pode ter vários agendamentos no dia, mas não dois no mesmo horário
 * @param {Object} request - {userId, date, time, ignoreAppointmentId, message}
 * @param {Object} connection - Conexão de withAgenda, com a agenda do cliente reservada
 */
async function assertClientFree({ userId, date, time, ignoreAppointmentId, message }, connection) {
  User.assertOpen(await User.findById(userId, connection));

  const sameDay = await Appointment.findByUserAndDate(userId, date, connection);
  const busy = sameDay.some((apt) =>
    apt.id !== ignoreAppointmentId && apt.status !== 'cancelled' && slotOf(apt).time === time
  );
  if (busy) {
    throw new AppError(409, 'SLOT_TAKEN', message || 'Você já tem um agendamento marcado para este mesmo horário.');
  }
}

module.exports = { assertClientFree, assertFuture, validateRequest };
