const assert = require('node:assert/strict');
const { before, describe, test } = require('node:test');
const { call, createService, createUser, createUsers, dayFromNow, query } = require('../support');

describe('Agendamento', () => {
  const date = dayFromNow(10);
  let clients, short, long;

  const book = (client, barber, service, time) =>
    call('POST', '/appointments', { as: client, body: { barberId: barber.id, serviceId: service.id, date, time } });

  before(async () => {
    [clients, short, long] = await Promise.all([
      createUsers(20), createService({ duration: 30 }), createService({ duration: 45 })
    ]);
  });

  test('de vários pedidos simultâneos para o mesmo horário, só um é aceito', async () => {
    const barber = await createUser('barber');
    const answers = await Promise.all(clients.map((client) => book(client, barber, short, '10:00')));

    assert.equal(answers.filter(({ status }) => status === 201).length, 1);
    assert.equal(answers.filter(({ code }) => code === 'SLOT_TAKEN').length, clients.length - 1);

    const [[{ total }]] = await query('SELECT COUNT(*) AS total FROM appointments WHERE barber_id = ?', [barber.id]);
    assert.equal(total, 1);
  });

  test('pedidos simultâneos que se sobrepõem também não passam juntos', async () => {
    for (let round = 0; round < 3; round++) {
      const barber = await createUser('barber');
      const answers = await Promise.all(clients.map((client, i) =>
        book(client, barber, long, i % 2 ? '16:00' : '16:30')));

      assert.equal(answers.filter(({ status }) => status === 201).length, 1);
      await query('DELETE FROM appointments WHERE barber_id = ?', [barber.id]);
    }
  });

  test('pedidos simultâneos para horários diferentes são todos aceitos', async () => {
    const [barber, others] = await Promise.all([createUser('barber'), createUsers(16)]);
    const times = Array.from({ length: 16 }, (_, i) => `${10 + Math.floor(i / 2)}:${i % 2 ? '30' : '00'}`);
    const answers = await Promise.all(times.map((time, i) => book(others[i], barber, short, time)));

    assert.deepEqual(answers.map(({ status }) => status), times.map(() => 201));
  });

  test('um atendimento não invade o outro', async () => {
    const barber = await createUser('barber');
    const [first, second, third, fourth] = await createUsers(4);

    // Ocupa das 10:00 às 10:45
    assert.equal((await book(first, barber, long, '10:00')).status, 201);
    assert.equal((await book(second, barber, short, '10:30')).code, 'SLOT_TAKEN');
    assert.equal((await book(second, barber, long, '09:30')).code, 'SLOT_TAKEN');

    // Encostar no anterior ou no seguinte pode
    assert.equal((await book(third, barber, short, '09:30')).status, 201);
    assert.equal((await book(fourth, barber, short, '11:00')).status, 201);
  });

  test('o cliente não marca o mesmo horário com dois barbeiros', async () => {
    const [client, [one, other]] = await Promise.all([createUser(), createUsers(2, 'barber')]);

    assert.equal((await book(client, one, long, '14:00')).status, 201);
    assert.equal((await book(client, other, short, '14:00')).code, 'SLOT_TAKEN');
    assert.equal((await book(client, other, short, '15:00')).status, 201);
  });
});
