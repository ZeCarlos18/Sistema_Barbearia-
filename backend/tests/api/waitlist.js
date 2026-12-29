const assert = require('node:assert/strict');
const { before, beforeEach, describe, test } = require('node:test');
const {
  call, createService, createUser, createUsers, dayFromNow, insertAppointment, query, statusOf
} = require('../support');

describe('Fila de espera', () => {
  const date = dayFromNow(10);
  const time = '10:00';
  let owner, first, second, barber, service, appointmentId;

  const join = (as) =>
    call('POST', '/waitlist', { as, body: { barberId: barber.id, serviceId: service.id, date, time } });
  const cancelBooking = () => call('PUT', `/appointments/${appointmentId}/cancel`, { as: owner });

  before(async () => {
    service = await createService();
  });

  beforeEach(async () => {
    [[owner, first, second], barber] = await Promise.all([createUsers(3), createUser('barber')]);
    appointmentId = await insertAppointment({ client: owner, barber, service, date, time });
  });

  test('a fila é só para horário ocupado e segue a ordem de chegada', async () => {
    assert.equal((await join(first)).data.position, 1);
    assert.equal((await join(second)).data.position, 2);

    const free = { barberId: barber.id, serviceId: service.id, date, time: '16:00' };
    assert.equal((await call('POST', '/waitlist', { as: first, body: free })).code, 'VALIDATION_ERROR');
  });

  test('quando o horário vaga, o primeiro da fila recebe a oferta e pode aceitar', async () => {
    const [{ data: one }, { data: two }] = [await join(first), await join(second)];
    assert.equal((await cancelBooking()).status, 200);
    assert.equal(await statusOf('waitlist_entries', one.id), 'notified');
    assert.equal(await statusOf('waitlist_entries', two.id), 'waiting');

    // A vaga oferecida fica guardada para quem recebeu
    const booking = { barberId: barber.id, serviceId: service.id, date, time };
    assert.equal((await call('POST', '/appointments', { as: owner, body: booking })).status, 409);
    assert.notEqual((await call('PUT', `/waitlist/${two.id}/accept`, { as: second })).status, 201);

    const accepted = await call('PUT', `/waitlist/${one.id}/accept`, { as: first });
    assert.equal(accepted.status, 201);
    assert.equal(await statusOf('appointments', accepted.data.id), 'confirmed');
    assert.equal(await statusOf('waitlist_entries', one.id), 'converted');
  });

  test('recusar passa a vaga ao próximo', async () => {
    const [{ data: one }, { data: two }] = [await join(first), await join(second)];
    await cancelBooking();

    assert.equal((await call('PUT', `/waitlist/${one.id}/refuse`, { as: first })).status, 200);
    assert.equal(await statusOf('waitlist_entries', two.id), 'notified');
  });

  test('oferta vencida não pode ser aceita', async () => {
    const { data: entry } = await join(first);
    await cancelBooking();
    await query('UPDATE waitlist_entries SET notified_at = NOW() - INTERVAL 1 DAY WHERE id = ?', [entry.id]);

    assert.equal((await call('PUT', `/waitlist/${entry.id}/accept`, { as: first })).status, 409);
  });
});
