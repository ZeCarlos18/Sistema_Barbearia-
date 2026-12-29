const Appointment = require('../models/Appointment');
const Service = require('../models/Service');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const { overlaps, toMinutes, toTime } = require('../utils/scheduleHelper');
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
 * O cliente pode ter vários agendamentos no dia, desde que um não se cruze com o outro
 * @param {Object} request - {userId, date, time, duration, ignoreAppointmentId}. `who` é como a
 *   mensagem chama o cliente
 * @param {Object} connection - Conexão de withAgenda, com a agenda do cliente reservada
 */
async function assertClientFree(
  { userId, date, time, duration, ignoreAppointmentId, who = 'Você' },
  connection
) {
  User.assertOpen(await User.findById(userId, connection));

  const start = toMinutes(time);
  const periods = (await Appointment.findClientBusyPeriods(userId, date, connection)).map((row) => ({
    id: row.id,
    start: toMinutes(row.start_time),
    end: toMinutes(row.end_time)
  }));
  const clash = periods.find((period) =>
    period.id !== ignoreAppointmentId && overlaps(start, start + duration, period.start, period.end)
  );
  if (clash) {
    throw new AppError(
      409,
      'SLOT_TAKEN',
      `${who} já tem um agendamento das ${toTime(clash.start)} às ${toTime(clash.end)}, que se cruza com este horário.`
    );
  }
}

module.exports = { assertClientFree, assertFuture, validateRequest };
