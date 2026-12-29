const assert = require('node:assert/strict');
const { before, beforeEach, describe, test } = require('node:test');
const {
  call, createService, createUser, createUsers, dayFromNow, insertAppointment, query
} = require('../support');

describe('Agenda do cliente', () => {
  const date = dayFromNow(10);
  let client, lucas, felipe, service;

  const request = (barber, time) => ({ barberId: barber.id, serviceId: service.id, date, time });
  const book = (barber, time) => call('POST', '/appointments', { as: client, body: request(barber, time) });

  before(async () => {
    service = await createService({ duration: 45 });
  });

  beforeEach(async () => {
    [client, [lucas, felipe]] = await Promise.all([createUser(), createUsers(2, 'barber')]);
  });

  test('horários que se cruzam são recusados, com qualquer barbeiro', async () => {
    assert.equal((await book(lucas, '14:00')).status, 201);

    for (const time of ['13:30', '14:00', '14:30']) {
      const refused = await book(felipe, time);
      assert.equal(refused.code, 'SLOT_TAKEN', time);
      assert.match(refused.body.message, /das 14:00 às 14:45/);
    }
    assert.equal((await book(felipe, '13:00')).status, 201);
    assert.equal((await book(felipe, '15:00')).status, 201);
  });

  test('o cancelado não conta', async () => {
    const { data } = await book(lucas, '14:00');
    await call('PUT', `/appointments/${data.id}/cancel`, { as: client });

    assert.equal((await book(felipe, '14:30')).status, 201);
  });

  test('de pedidos simultâneos que se cruzam, só um é aceito', async () => {
    for (let round = 0; round < 5; round++) {
      const answers = await Promise.all([book(lucas, '10:00'), book(felipe, '10:30')]);
      assert.deepEqual(answers.map(({ status }) => status).sort(), [201, 409]);
      await query('DELETE FROM appointments WHERE user_id = ?', [client.id]);
    }
  });

  test('vale também ao remarcar e na fila de espera', async () => {
    await book(lucas, '14:00');
    const { data: { id } } = await book(felipe, '16:00');
    const reschedule = (as, time) =>
      call('PATCH', `/appointments/${id}/reschedule`, { as, body: { date, time } });

    assert.match((await reschedule(client, '14:30')).body.message, /^Você já tem/);
    assert.match((await reschedule(felipe, '14:30')).body.message, /^O cliente já tem/);
    // O próprio agendamento não atrapalha a mudança dele
    assert.equal((await reschedule(client, '16:30')).status, 200);

    await insertAppointment({ client: await createUser(), barber: felipe, service, date, time: '13:30' });
    const queue = await call('POST', '/waitlist', { as: client, body: request(felipe, '13:30') });
    assert.equal(queue.code, 'SLOT_TAKEN');
    assert.match(queue.body.message, /^Você já tem/);
  });
});
