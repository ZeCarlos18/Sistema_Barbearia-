const assert = require('node:assert/strict');
const { before, describe, test } = require('node:test');
const { call, createService, createUser, createUsers, dayFromNow, insertAppointment, query } = require('../support');

describe('Resumo do chefe', () => {
  const date = dayFromNow(20);
  const ZERO = { appointments: 0, completed: 0, remaining: 0, forecast: 0, billed: 0 };
  let admin, client, barbers;

  const summary = (day = date, as = admin) => call('GET', `/admin/summary?date=${day}`, { as });
  const of = (data, { id }) => {
    const { appointments, completed, remaining, forecast, billed } = data.barbers.find((item) => item.id === id);
    return { appointments, completed, remaining, forecast, billed };
  };

  before(async () => {
    [admin, client, barbers] = await Promise.all([createUser('admin'), createUser(), createUsers(3, 'barber')]);
    const [cheap, expensive] = [await createService({ price: 25.1 }), await createService({ price: 50.2 })];

    const [one, two] = barbers;
    for (const [barber, service, time, status] of [
      [one, cheap, '09:00', 'completed'],
      [one, expensive, '10:00', 'confirmed'],
      [one, cheap, '11:00', 'cancelled'],
      [one, cheap, '12:00', 'no_show'],
      [two, expensive, '09:00', 'completed'],
      [two, cheap, '10:00', 'pending']
    ]) {
      await insertAppointment({ client, barber, service, date, time, status });
    }
  });

  test('soma o dia por barbeiro e no total, sem cancelados nem faltas', async () => {
    const { status, data } = await summary();
    const [one, two, idle] = barbers;

    assert.deepEqual([status, data.date], [200, date]);
    assert.deepEqual(of(data, one), { appointments: 2, completed: 1, remaining: 1, forecast: 75.3, billed: 25.1 });
    assert.deepEqual(of(data, two), { appointments: 2, completed: 1, remaining: 1, forecast: 75.3, billed: 50.2 });
    assert.deepEqual(of(data, idle), ZERO);
    assert.deepEqual(data.totals, { appointments: 4, completed: 2, remaining: 2, forecast: 150.6, billed: 75.3 });
  });

  test('barbeiro desativado só aparece no dia em que atendeu', async () => {
    const [one] = barbers;
    await query('UPDATE users SET active = 0 WHERE id = ?', [one.id]);
    const worked = await summary();
    const idle = await summary(dayFromNow(21));
    await query('UPDATE users SET active = 1 WHERE id = ?', [one.id]);

    assert.equal(of(worked.data, one).billed, 25.1);
    assert.ok(!idle.data.barbers.some(({ id }) => id === one.id));
    assert.deepEqual(idle.data.totals, ZERO);
  });

  test('sem data, é o dia de hoje na barbearia', async () => {
    assert.equal((await call('GET', '/admin/summary', { as: admin })).data.date, dayFromNow(0));
  });

  test('só o chefe vê, e a data precisa existir', async () => {
    assert.equal((await summary(date, barbers[0])).code, 'FORBIDDEN');
    assert.equal((await summary(date, client)).code, 'FORBIDDEN');
    assert.equal((await summary('2027-02-31')).code, 'VALIDATION_ERROR');
    assert.equal((await summary('amanha')).code, 'VALIDATION_ERROR');
  });
});
