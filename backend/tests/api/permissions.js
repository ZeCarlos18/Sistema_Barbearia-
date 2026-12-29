const assert = require('node:assert/strict');
const { before, describe, test } = require('node:test');
const { call, createService, createUser, dayFromNow, insertAppointment, statusOf } = require('../support');

describe('Permissões por papel', () => {
  const date = dayFromNow(10);
  let admin, barber, otherBarber, client, otherClient, service, appointmentId;

  before(async () => {
    [admin, barber, otherBarber, client, otherClient, service] = await Promise.all([
      createUser('admin'), createUser('barber'), createUser('barber'), createUser(), createUser(), createService()
    ]);
    appointmentId = await insertAppointment({ client, barber, service, date, time: '10:00' });
  });

  test('sem entrar, a API responde 401', async () => {
    for (const [method, route] of [
      ['GET', '/users/profile'],
      ['GET', '/appointments/my'],
      ['POST', '/appointments'],
      ['POST', '/waitlist'],
      ['GET', '/notifications'],
      ['GET', '/admin/barbers']
    ]) {
      const { status, code } = await call(method, route);
      assert.deepEqual([status, code], [401, 'UNAUTHENTICATED'], `${method} ${route}`);
    }
  });

  test('só o chefe administra barbeiros, serviços e contas', async () => {
    const newService = { name: 'Corte', description: 'Novo', price: 30, duration: 30 };
    for (const [method, route, body] of [
      ['GET', '/admin/barbers'],
      ['GET', `/admin/barbers/${barber.id}`],
      ['DELETE', `/admin/barbers/${otherBarber.id}`],
      ['GET', '/auth/users'],
      ['GET', '/appointments'],
      ['POST', '/services', newService],
      ['DELETE', `/services/${service.id}`]
    ]) {
      for (const [role, as] of [['cliente', client], ['barbeiro', barber]]) {
        const { status, code } = await call(method, route, { as, body });
        assert.deepEqual([status, code], [403, 'FORBIDDEN'], `${role}: ${method} ${route}`);
      }
    }

    assert.equal((await call('GET', '/admin/barbers', { as: admin })).status, 200);
    assert.equal((await call('POST', '/services', { as: admin, body: newService })).status, 201);
  });

  test('cada um mexe só nos seus agendamentos', async () => {
    const route = `/appointments/${appointmentId}`;
    const reschedule = { date, time: '15:00' };
    for (const [method, path, as, body] of [
      ['PUT', `${route}/cancel`, otherClient],
      ['PUT', `${route}/cancel`, otherBarber],
      ['PATCH', `${route}/reschedule`, otherClient, reschedule],
      ['PATCH', `${route}/reschedule`, otherBarber, reschedule],
      ['PUT', `${route}/status`, client, { status: 'completed' }],
      ['PUT', `${route}/status`, otherBarber, { status: 'cancelled' }]
    ]) {
      const { status, code } = await call(method, path, { as, body });
      assert.deepEqual([status, code], [403, 'FORBIDDEN'], `${method} ${path}`);
    }

    assert.equal(await statusOf('appointments', appointmentId), 'confirmed');
    assert.equal((await call('PUT', `${route}/cancel`, { as: client })).status, 200);
  });
});
