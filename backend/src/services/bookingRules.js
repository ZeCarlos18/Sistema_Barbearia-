const Appointment = require('../models/Appointment');
const Service = require('../models/Service');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const { combineServices } = require('../utils/combineServices');
const { overlaps, toMinutes, toTime } = require('../utils/scheduleHelper');
const { startOf } = require('../utils/shopTime');
const { isDate, isId, isTime } = require('../utils/validation');

const MAX_SERVICES = 10;

function assertFuture({ date, time }) {
  if (startOf({ date, time }) <= new Date()) {
    throw new AppError(400, 'PAST_TIME', 'Não é possível agendar em um horário passado.');
  }
}

/**
 * Buscar os serviços de um pedido, que vêm em serviceIds ou, quando é um só, em serviceId
 * @returns {Array} Ativos ou não, na ordem escolhida
 */
async function findServices({ serviceIds, serviceId }) {
  const list = serviceIds ?? [serviceId];
  if (!Array.isArray(list) || list.length === 0 || list.length > MAX_SERVICES || !list.every(isId)) {
    throw new AppError(400, 'VALIDATION_ERROR', `Escolha de 1 a ${MAX_SERVICES} serviços válidos.`);
  }

  const ids = list.map(Number);
  if (new Set(ids).size < ids.length) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Cada serviço só pode entrar uma vez no mesmo agendamento.');
  }

  const services = await Service.findByIds(ids);
  if (services.length < ids.length) throw new AppError(404, 'NOT_FOUND', 'Serviço não encontrado.');
  return services;
}

/** Confere os campos de um pedido de horário e devolve os serviços, como em combineServices. */
async function validateRequest({ barberId, serviceIds, serviceId, date, time }) {
  if (!isId(barberId) || !isDate(date) || !isTime(time)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Informe barbeiro, serviço, data e horário válidos.');
  }

  const services = await findServices({ serviceIds, serviceId });
  if (!services.every(({ active }) => active)) throw new AppError(404, 'NOT_FOUND', 'Serviço não encontrado.');

  assertFuture({ date, time });
  return combineServices(services);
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

module.exports = { assertClientFree, assertFuture, findServices, validateRequest };
