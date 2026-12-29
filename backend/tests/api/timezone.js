const assert = require('node:assert/strict');
const { after, afterEach, before, describe, mock, test } = require('node:test');
const { call, createService, createUser, insertAppointment } = require('../support');

describe('Fuso horário', () => {
  // A barbearia fica em Fortaleza (UTC-3), e o servidor pode estar em qualquer fuso
  const ZONES = { UTC: 0, 'America/Fortaleza': 180, 'Asia/Tokyo': -540 };
  const originalZone = process.env.TZ;
  let barber, client, service;

  /** Põe o servidor em um fuso e em um instante, com um barbeiro e um cliente novos. */
  async function setServer(zone, instant) {
    process.env.TZ = zone;
    mock.timers.enable({ apis: ['Date'], now: new Date(instant) });
    assert.equal(new Date().getTimezoneOffset(), ZONES[zone]);
    [barber, client] = await Promise.all([createUser('barber'), createUser()]);
  }

  const book = (date, time) =>
    call('POST', '/appointments', { as: client, body: { barberId: barber.id, serviceId: service.id, date, time } });

  before(async () => {
    service = await createService({ price: 25 });
  });

  afterEach(() => mock.timers.reset());

  after(() => {
    if (originalZone === undefined) delete process.env.TZ;
    else process.env.TZ = originalZone;
  });

  for (const zone of Object.keys(ZONES)) {
    test(`servidor em ${zone}: à noite, a barbearia ainda está no mesmo dia`, async () => {
      await setServer(zone, '2027-03-10T01:30:00Z'); // 22:30 do dia 9 na barbearia

      assert.equal((await book('2027-03-09', '18:00')).code, 'PAST_TIME');
      const booked = await book('2027-03-10', '09:00');
      assert.deepEqual([booked.status, booked.data?.date], [201, '2027-03-10']);

      await insertAppointment({ client, barber, service, date: '2027-03-09', time: '10:00', status: 'completed' });
      const { data } = await call('GET', `/barber/${barber.id}/dashboard`, { as: barber });
      const { billedToday, forecastToday } = data.appointments.statistics;
      assert.deepEqual([billedToday, forecastToday], [25, 25]);
    });

    test(`servidor em ${zone}: durante o dia, só o que já passou é recusado`, async () => {
      await setServer(zone, '2027-03-10T13:10:00Z'); // 10:10 na barbearia

      assert.equal((await book('2027-03-10', '10:00')).code, 'PAST_TIME');
      assert.equal((await book('2027-03-10', '10:30')).status, 201);
    });
  }
});
