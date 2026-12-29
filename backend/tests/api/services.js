const assert = require('node:assert/strict');
const { before, beforeEach, describe, test } = require('node:test');
const {
  call, createService, createUser, createUsers, dayFromNow, insertAppointment, query, statusOf
} = require('../support');

describe('Vários serviços', () => {
  const date = dayFromNow(10);
  const BOTH = 'Serviço de 45 min + Serviço de 30 min';
  let haircut, beard, both, client, other, barber;

  const request = (services, time) => ({
    barberId: barber.id, serviceIds: services.map(({ id }) => id), date, time
  });
  const book = (as, services, time) => call('POST', '/appointments', { as, body: request(services, time) });
  const join = (as, services, time) => call('POST', '/waitlist', { as, body: request(services, time) });

  /** Situação de um horário na lista do dia, para os serviços escolhidos. */
  async function slotAt(time, services) {
    const ids = services.map(({ id }) => id).join(',');
    const { data } = await call('GET', `/available-times?barberId=${barber.id}&date=${date}&serviceIds=${ids}`);
    return data.slots.find((slot) => slot.time === time);
  }

  before(async () => {
    haircut = await createService({ duration: 45, price: 35.9 });
    beard = await createService({ duration: 30, price: 20.2 });
    both = [haircut, beard];
  });

  beforeEach(async () => {
    [[client, other], barber] = await Promise.all([createUsers(2), createUser('barber')]);
  });

  test('viram um agendamento só, com tempo e preço somados, para o cliente e o barbeiro', async () => {
    const { status, data } = await book(client, both, '14:00');
    assert.equal(status, 201);
    assert.deepEqual(
      [data.serviceIds, data.duration, data.price, data.endTime],
      [[haircut.id, beard.id], 75, 56.1, '15:15']
    );

    const mine = await call('GET', '/appointments/my', { as: client });
    const agenda = await call('GET', `/appointments/schedule/${barber.id}/date/${date}`, { as: barber });
    for (const list of [mine.data, agenda.data.appointments]) {
      assert.equal(list.length, 1);
      const [{ service_name: name, service_ids: ids, service_duration: duration, price }] = list;
      assert.deepEqual([name, ids, duration, price], [BOTH, [haircut.id, beard.id], 75, 56.1]);
    }
  });

  test('ocupam a agenda até o fim do último', async () => {
    await book(client, both, '14:00');

    assert.equal((await book(other, [beard], '15:00')).code, 'SLOT_TAKEN');
    assert.equal((await book(other, [beard], '15:30')).status, 201);
  });

  test('se a soma não couber, o horário é recusado e a resposta diz que não dá tempo', async () => {
    await insertAppointment({ client: other, barber, service: beard, date, time: '15:00' });

    assert.deepEqual(await slotAt('14:00', both), { time: '14:00', status: 'occupied', freeMinutes: 60 });
    assert.deepEqual(await slotAt('15:00', both), { time: '15:00', status: 'occupied' });
    assert.deepEqual(await slotAt('14:00', [haircut]), { time: '14:00', status: 'available' });

    const refused = await book(client, both, '14:00');
    assert.equal(refused.code, 'SLOT_TAKEN');
    assert.match(refused.body.message, /Não dá tempo.* 60 min livres.* 75 min/);

    assert.equal((await book(client, [haircut], '14:00')).status, 201);
  });

  test('juntos precisam terminar até a hora de fechar', async () => {
    assert.deepEqual(await slotAt('18:00', both), { time: '18:00', status: 'blocked', freeMinutes: 60 });
    assert.equal((await book(client, both, '18:00')).code, 'BARBER_UNAVAILABLE');
    assert.equal((await join(client, both, '18:00')).code, 'BARBER_UNAVAILABLE');
    assert.equal((await book(client, both, '17:30')).status, 201);

    // Um serviço só pode passar um pouco, desde que comece antes
    assert.equal((await book(other, [haircut], '18:30')).status, 409);
    await query('DELETE FROM appointments WHERE user_id = ?', [client.id]);
    assert.equal((await book(other, [haircut], '18:30')).status, 201);
  });

  test('lista malformada ou com serviço que não existe não marca nada', async () => {
    const send = (serviceIds) =>
      call('POST', '/appointments', { as: client, body: { ...request([], '10:00'), serviceIds } });
    const inactive = await createService();
    await query('UPDATE services SET active = 0 WHERE id = ?', [inactive.id]);

    for (const wrong of [[], [haircut.id, haircut.id], [haircut.id, String(haircut.id)], ['x'], [[haircut.id]], haircut.id,
      Array.from({ length: 11 }, (_, i) => i + 1)]) {
      assert.equal((await send(wrong)).code, 'VALIDATION_ERROR', JSON.stringify(wrong));
    }
    assert.equal((await send([haircut.id, 999999])).code, 'NOT_FOUND');
    assert.equal((await send([haircut.id, inactive.id])).code, 'NOT_FOUND');

    const [[{ total }]] = await query('SELECT COUNT(*) AS total FROM appointments WHERE user_id = ?', [client.id]);
    assert.equal(total, 0);
  });

  test('o barbeiro também registra vários para quem está no balcão', async () => {
    const body = { ...request(both, '11:00'), clientName: 'Cliente do balcão' };
    assert.equal((await call('POST', '/appointments/manual', { as: barber, body })).data.duration, 75);
    assert.equal((await slotAt('12:00', [beard])).status, 'occupied');
  });

  test('remarcar leva todos os serviços junto', async () => {
    const { data: { id } } = await book(client, both, '10:00');
    await insertAppointment({ client: other, barber, service: beard, date, time: '16:00' });
    const reschedule = (time) =>
      call('PATCH', `/appointments/${id}/reschedule`, { as: client, body: { date, time } });

    assert.equal((await reschedule('15:00')).code, 'SLOT_TAKEN');
    assert.equal((await reschedule('18:00')).code, 'BARBER_UNAVAILABLE');

    const { status, data } = await reschedule('14:30');
    assert.equal(status, 200);
    assert.deepEqual([data.end_time, data.service_name, data.price], ['15:45:00', BOTH, 56.1]);
  });

  test('a fila só oferece a vaga quando todos cabem, e aceitar marca todos', async () => {
    const [first, next] = [
      await insertAppointment({ client: other, barber, service: haircut, date, time: '14:00' }),
      await insertAppointment({ client: await createUser(), barber, service: beard, date, time: '15:00' })
    ];
    const { data: entry } = await join(client, both, '14:00');
    assert.deepEqual(entry.serviceIds, [haircut.id, beard.id]);

    await call('PUT', `/appointments/${first}/cancel`, { as: barber });
    assert.equal(await statusOf('waitlist_entries', entry.id), 'waiting');

    await call('PUT', `/appointments/${next}/cancel`, { as: barber });
    assert.equal(await statusOf('waitlist_entries', entry.id), 'notified');

    // A oferta guarda o período inteiro
    assert.equal((await book(other, [beard], '15:00')).code, 'SLOT_TAKEN');

    const accepted = await call('PUT', `/waitlist/${entry.id}/accept`, { as: client });
    assert.equal(accepted.status, 201);
    assert.deepEqual([accepted.data.serviceIds, accepted.data.price], [[haircut.id, beard.id], 56.1]);
  });

  test('um serviço usado junto de outro não pode ser apagado', async () => {
    const [extra, chief] = await Promise.all([createService({ duration: 15 }), createUser('admin')]);
    await book(client, [haircut, extra], '10:00');

    assert.equal((await call('DELETE', `/services/${extra.id}`, { as: chief })).code, 'INVALID_STATUS');
  });
});
