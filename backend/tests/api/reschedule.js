const assert = require('node:assert/strict');
const { before, beforeEach, describe, test } = require('node:test');
const {
  call, createService, createUser, createUsers, dayFromNow, insertAppointment, query, statusOf
} = require('../support');

describe('Remarcação', () => {
  const date = dayFromNow(10);
  const nextDay = dayFromNow(11);
  let barber, client, service;

  const reschedule = (id, as, time, day = nextDay) =>
    call('PATCH', `/appointments/${id}/reschedule`, { as, body: { date: day, time } });

  before(async () => {
    service = await createService({ duration: 45, price: 50 });
  });

  beforeEach(async () => {
    [client, barber] = await Promise.all([createUser(), createUser('barber')]);
  });

  test('remarcar muda só o dia e a hora do mesmo agendamento', async () => {
    const id = await insertAppointment({ client, barber, service, date, time: '10:00' });
    assert.equal((await reschedule(id, client, '15:00')).status, 200);

    const [rows] = await query(
      'SELECT id, barber_id, service_id, price, date, time, end_time, status FROM appointments WHERE user_id = ?',
      [client.id]
    );
    assert.deepEqual(rows.map((row) => ({ ...row })), [{
      id, barber_id: barber.id, service_id: service.id, price: 50,
      date: nextDay, time: '15:00:00', end_time: '15:45:00', status: 'confirmed'
    }]);
  });

  test('o horário antigo fica livre, e o novo não pode estar ocupado', async () => {
    const other = await createUser();
    const id = await insertAppointment({ client, barber, service, date, time: '10:00' });
    await insertAppointment({ client: other, barber, service, date: nextDay, time: '16:00' });

    assert.equal((await reschedule(id, barber, '15:30')).code, 'SLOT_TAKEN');
    assert.equal((await reschedule(id, barber, '20:00')).code, 'BARBER_UNAVAILABLE');
    assert.equal((await reschedule(id, barber, '10:00', dayFromNow(-1))).code, 'PAST_TIME');
    assert.equal((await reschedule(id, barber, '14:00')).status, 200);

    const booking = { barberId: barber.id, serviceId: service.id, date, time: '10:00' };
    assert.equal((await call('POST', '/appointments', { as: other, body: booking })).status, 201);
  });

  test('de várias remarcações simultâneas para o mesmo horário, só uma vale', async () => {
    const clients = await createUsers(5);
    const ids = await Promise.all(clients.map((as, i) =>
      insertAppointment({ client: as, barber, service, date, time: `${10 + i}:00` })));
    const answers = await Promise.all(ids.map((id, i) => reschedule(id, clients[i], '15:00')));

    assert.equal(answers.filter(({ status }) => status === 200).length, 1);
    assert.equal(answers.filter(({ code }) => code === 'SLOT_TAKEN').length, 4);
  });

  test('agendamento cancelado não se remarca', async () => {
    const id = await insertAppointment({ client, barber, service, date, time: '10:00', status: 'cancelled' });

    assert.equal((await reschedule(id, barber, '15:00')).code, 'INVALID_STATUS');
    assert.equal(await statusOf('appointments', id), 'cancelled');
  });
});
