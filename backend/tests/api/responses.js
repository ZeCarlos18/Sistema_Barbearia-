const assert = require('node:assert/strict');
const { before, describe, test } = require('node:test');
const { call, createService, createUser, dayFromNow, insertAppointment } = require('../support');

describe('Respostas e painéis', () => {
  let client, barber, service;

  before(async () => {
    [client, barber, service] = await Promise.all([createUser(), createUser('barber'), createService({ price: 32.5 })]);
    for (let day = 1; day <= 5; day++) {
      await insertAppointment({
        client, barber, service, date: dayFromNow(-day), time: '10:00', status: day > 3 ? 'cancelled' : 'completed'
      });
    }
  });

  test('sucesso traz data, e erro traz code e message', async () => {
    const ok = await call('GET', `/services/${service.id}`);
    assert.deepEqual([ok.body.success, ok.data.price], [true, 32.5]);

    const missing = await call('GET', '/services/999999');
    assert.deepEqual([missing.status, missing.body.success, missing.code], [404, false, 'NOT_FOUND']);
    assert.ok(missing.body.error.message);
  });

  test('as listas longas vêm em páginas', async () => {
    const { data, body } = await call('GET', '/appointments/my?page=2&limit=2', { as: client });
    assert.equal(data.length, 2);
    assert.deepEqual([body.meta.page, body.meta.limit, body.meta.total], [2, 2, 5]);

    assert.equal((await call('GET', '/appointments/my', { as: client })).data.length, 5);
    assert.equal((await call('GET', '/appointments/my?page=0', { as: client })).code, 'VALIDATION_ERROR');
  });

  test('o faturamento conta só o que foi concluído', async () => {
    const admin = await createUser('admin');
    const { data } = await call('GET', `/admin/barbers/${barber.id}`, { as: admin });

    assert.equal(data.statistics.totalRevenue, 97.5);
  });

  test('o painel do dia separa o previsto do faturado', async () => {
    const today = dayFromNow(0);
    for (const [time, status] of [['10:00', 'completed'], ['11:00', 'confirmed'], ['12:00', 'cancelled'], ['13:00', 'no_show']]) {
      await insertAppointment({ client, barber, service, date: today, time, status });
    }

    const { data } = await call('GET', `/barber/${barber.id}/dashboard`, { as: barber });
    const { billedToday, forecastToday } = data.appointments.statistics;
    assert.deepEqual([billedToday, forecastToday], [32.5, 65]);
  });

  test('a agenda de um dia traz também o que já foi encerrado, menos os cancelados', async () => {
    const date = dayFromNow(-10);
    for (const [time, status] of [['13:00', 'no_show'], ['12:00', 'cancelled'], ['11:00', 'completed'], ['10:00', 'confirmed']]) {
      await insertAppointment({ client, barber, service, date, time, status });
    }

    const { data } = await call('GET', `/appointments/schedule/${barber.id}/date/${date}`, { as: barber });
    assert.deepEqual(data.appointments.map(({ status }) => status), ['confirmed', 'completed', 'no_show']);
    assert.equal(data.scheduledAppointments, 3);
  });
});
