const assert = require('node:assert/strict');
const { before, beforeEach, describe, test } = require('node:test');
const { call, createService, createUser, dayFromNow, insertAppointment, statusOf } = require('../support');

describe('Bloqueio da agenda', () => {
  const date = dayFromNow(10);
  let barber, client, service;

  const block = (as, extra = {}) => call('POST', '/unavailabilities', {
    as,
    body: {
      barberId: barber.id, startDate: date, endDate: date, startTime: '12:00', endTime: '14:00',
      action: 'maintenance_warning', ...extra
    }
  });
  const book = (time) =>
    call('POST', '/appointments', { as: client, body: { barberId: barber.id, serviceId: service.id, date, time } });

  before(async () => {
    [client, service] = await Promise.all([createUser(), createService({ duration: 30 })]);
  });

  beforeEach(async () => {
    barber = await createUser('barber');
  });

  test('horário bloqueado some da lista e não aceita agendamento', async () => {
    assert.equal((await block(barber)).status, 201);

    const { data } = await call('GET', `/appointments/available-times/${barber.id}?date=${date}`);
    assert.deepEqual(data.availableTimes.filter((time) => time >= '11:30' && time <= '14:00'), ['11:30', '14:00']);

    assert.equal((await book('12:00')).code, 'BARBER_UNAVAILABLE');
    assert.equal((await book('13:30')).code, 'BARBER_UNAVAILABLE');
    assert.equal((await book('14:00')).status, 201);
  });

  test('bloqueio com cancelamento automático cancela e avisa o cliente', async () => {
    const [inside, outside] = [
      await insertAppointment({ client, barber, service, date, time: '12:30' }),
      await insertAppointment({ client, barber, service, date, time: '16:00' })
    ];

    const { status, body } = await block(barber, { action: 'auto_cancel' });
    assert.deepEqual([status, body.affectedAppointments], [201, 1]);
    assert.equal(await statusOf('appointments', inside), 'cancelled');
    assert.equal(await statusOf('appointments', outside), 'confirmed');

    const { data } = await call('GET', '/notifications', { as: client });
    assert.ok(data.some((item) => item.related_appointment_id === inside));
  });

  test('só o dono da agenda ou o chefe bloqueia', async () => {
    const [otherBarber, admin] = [await createUser('barber'), await createUser('admin')];

    assert.equal((await block(client)).code, 'FORBIDDEN');
    assert.equal((await block(otherBarber)).code, 'FORBIDDEN');
    assert.equal((await block(admin)).status, 201);
  });
});
