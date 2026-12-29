const assert = require('node:assert/strict');
const { beforeEach, describe, test } = require('node:test');
const { call, createService, createUser, dayFromNow, insertAppointment, query, statusOf } = require('../support');

describe('Conta e dados pessoais', () => {
  let client, barber, service;

  const close = (as, password) => call('DELETE', '/users/profile', { as, body: { password } });

  beforeEach(async () => {
    [client, barber, service] = await Promise.all([createUser(), createUser('barber'), createService()]);
  });

  test('excluir a conta cancela o que está marcado e apaga a identificação', async () => {
    const next = await insertAppointment({ client, barber, service, date: dayFromNow(1), time: '10:00' });
    const past = await insertAppointment({
      client, barber, service, date: dayFromNow(-5), time: '10:00', status: 'completed'
    });
    assert.equal((await close(client, client.password)).status, 200);

    assert.equal(await statusOf('appointments', next), 'cancelled');
    assert.equal(await statusOf('appointments', past), 'completed');

    const [[row]] = await query('SELECT email, phone, password, active FROM users WHERE id = ?', [client.id]);
    assert.deepEqual({ ...row }, { email: null, phone: null, password: null, active: 0 });
    assert.equal((await call('GET', '/users/profile', { as: client })).code, 'UNAUTHENTICATED');
  });

  test('só o cliente exclui a própria conta, com a senha certa', async () => {
    assert.equal((await close(client, 'errada')).code, 'VALIDATION_ERROR');
    assert.equal((await close(barber, barber.password)).code, 'FORBIDDEN');
    assert.equal((await call('GET', '/users/profile', { as: client })).status, 200);
  });

  test('baixar os dados traz os da pessoa e de mais ninguém', async () => {
    const other = await createUser();
    const mine = await insertAppointment({ client, barber, service, date: dayFromNow(3), time: '10:00' });
    await insertAppointment({ client: other, barber, service, date: dayFromNow(3), time: '11:00' });

    const { data } = await call('GET', '/users/profile/export', { as: client });
    assert.equal(data.profile.email, client.email);
    assert.deepEqual(data.appointments.map(({ id }) => id), [mine]);
    assert.ok(!('password' in data.profile));
  });
});
