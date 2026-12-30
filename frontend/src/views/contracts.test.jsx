/** Telas testadas com respostas iguais às dos contratos. */
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from '../App';
import { mockApi, signIn } from '../test/api';
import { addDays, todayISO } from '../utils/dateUtils';

const day = addDays(todayISO(), 3);
const yesterday = addDays(todayISO(), -1);
const appointment = {
  id: 5,
  barber_id: 2,
  service_id: 3,
  service_ids: [3],
  service_name: 'Corte',
  barber_name: 'Lucas',
  user_name: 'Ana Souza',
  price: '50.00',
  duration: 45,
  date: day,
  time: '10:00:00',
  status: 'confirmed',
};
const dayRoutes = {
  'GET /api/barber-availability/2': { available_days: null, start_time: null, end_time: null },
  'GET /api/available-times*': { closed: false, slots: [{ time: '14:30', status: 'available' }] },
};

const open = (path) => {
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  );
  return userEvent.setup();
};
const enable = (features) => vi.stubEnv('VITE_FEATURES', features);
const find = (calls, method, path) =>
  calls.filter((call) => call.method === method && call.path.startsWith(path));

beforeEach(() => signIn({ role: 'client' }));

describe('C-01 remarcar', () => {
  test('com menos de 24 h, o cliente é orientado a falar com a barbearia', async () => {
    const soon = new Date(Date.now() + 2 * 60 * 60 * 1000);
    const date = [soon.getFullYear(), soon.getMonth() + 1, soon.getDate()]
      .map((part) => String(part).padStart(2, '0'))
      .join('-');
    const time = `${String(soon.getHours()).padStart(2, '0')}:00:00`;
    mockApi({ 'GET /api/appointments/my': [{ ...appointment, date, time }] });
    open('/appointments');
    expect(await screen.findByText(/Faltam menos de 24 h/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remarcar' })).not.toBeInTheDocument();
  });

  test('faz uma chamada só, sem criar nem cancelar', async () => {
    const calls = mockApi({
      'GET /api/appointments/my': [appointment],
      'PATCH /api/appointments/5/reschedule': appointment,
      ...dayRoutes,
    });
    const user = open('/appointments');
    await user.click(await screen.findByRole('button', { name: 'Remarcar' }));
    await user.click(await screen.findByRole('button', { name: '14:30' }));
    await user.click(screen.getByRole('button', { name: /^Remarcar para/ }));
    expect(await screen.findByText(/Horário remarcado/)).toBeInTheDocument();
    expect(calls.filter(({ method }) => method !== 'GET')).toEqual([
      { method: 'PATCH', path: '/api/appointments/5/reschedule', body: { date: day, time: '14:30' } },
    ]);
  });

  test('em 409 mostra o motivo e busca os horários de novo', async () => {
    const calls = mockApi({
      'GET /api/appointments/my': [appointment],
      'PATCH /api/appointments/5/reschedule': { status: 409, code: 'SLOT_TAKEN', message: 'Horário ocupado.' },
      ...dayRoutes,
    });
    const user = open('/appointments');
    await user.click(await screen.findByRole('button', { name: 'Remarcar' }));
    await user.click(await screen.findByRole('button', { name: '14:30' }));
    await user.click(screen.getByRole('button', { name: /^Remarcar para/ }));
    expect(await screen.findByText('Horário ocupado.')).toBeInTheDocument();
    await waitFor(() => expect(find(calls, 'GET', '/api/available-times')).toHaveLength(2));
  });
});

test('agendar: confirma na tela da hora, mostra o bilhete e o menu começa outro', async () => {
  const day = addDays(todayISO(), 1);
  const calls = mockApi({
    'GET /api/services': [{ id: 3, name: 'Corte', price: 50, duration: 45 }],
    'GET /api/users/barbers': [{ id: 2, name: 'Lucas', photoUrl: null }],
    'GET /api/available-times*': { closed: false, slots: [{ time: '10:00', status: 'available' }] },
    'POST /api/appointments': { id: 9 },
  });
  const user = open(`/booking?service=3&barber=2&date=${day}`);
  await user.click(await screen.findByRole('button', { name: '10:00' }));
  await user.click(screen.getByRole('button', { name: 'Confirmar agendamento' }));
  expect(await screen.findByRole('heading', { name: 'Horário confirmado' })).toBeInTheDocument();
  expect(screen.getByText('com Lucas, até 10:45')).toBeInTheDocument();
  expect(find(calls, 'POST', '/api/appointments')[0].body).toEqual({
    barberId: 2,
    serviceIds: [3],
    date: day,
    time: '10:00',
  });
  await user.click(screen.getByRole('link', { name: /^Agendar/ }));
  expect(await screen.findByRole('heading', { name: 'Escolha os serviços' })).toBeInTheDocument();
});

describe('C-18 vários serviços', () => {
  const free = { closed: false, slots: [{ time: '10:00', status: 'available' }] };
  const catalog = {
    ...dayRoutes,
    'GET /api/services': [
      { id: 3, name: 'Degradê', price: '45.00', duration: 45 },
      { id: 5, name: 'Barba', price: '30.50', duration: 30 },
    ],
    'GET /api/users/barbers': [{ id: 2, name: 'Lucas Almeida', photoUrl: null }],
    'GET /api/available-times*': free,
  };
  const lastSearch = (calls) =>
    new URLSearchParams(find(calls, 'GET', '/api/available-times').at(-1).path.split('?')[1]);

  test('soma tempo e preço, e marca um horário só', async () => {
    const calls = mockApi({ ...catalog, 'POST /api/appointments': { id: 9 } });
    const user = open(`/booking?date=${day}`);
    expect(await screen.findByRole('button', { name: 'Continuar' })).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: /Degradê/ }));
    screen.getByRole('checkbox', { name: /Barba/ }).focus();
    await user.keyboard(' ');
    const total = screen.getByText('2 serviços').closest('[aria-live]');
    expect(total).toHaveTextContent(/R\$\s75,50\s*1\sh\s15\smin/);
    await user.click(screen.getByRole('button', { name: 'Continuar' }));
    await user.click(await screen.findByRole('button', { name: /Lucas/ }));
    await user.click(await screen.findByRole('button', { name: '10:00' }));
    expect(lastSearch(calls).get('serviceIds')).toBe('3,5');
    await user.click(screen.getByRole('button', { name: 'Confirmar agendamento' }));
    expect(await screen.findByRole('heading', { name: 'Degradê + Barba' })).toBeInTheDocument();
    expect(screen.getByText('com Lucas Almeida, até 11:15')).toBeInTheDocument();
    expect(find(calls, 'POST', '/api/appointments')[0].body.serviceIds).toEqual([3, 5]);
  });

  test('sem tempo para tudo, explica e deixa mudar os serviços', async () => {
    const short = { time: '15:00', status: 'occupied', freeMinutes: 60 };
    const calls = mockApi({
      ...catalog,
      'GET /api/available-times*': (_, params) =>
        params.get('serviceIds') === '3,5' ? { closed: false, slots: [short] } : free,
    });
    const user = open(`/booking?service=3,5&barber=2&date=${day}`);
    await user.click(await screen.findByRole('button', { name: /15:00, só 1\sh, não dá tempo/ }));
    const dialog = screen.getByRole('dialog', { name: 'Não dá tempo às 15:00' });
    expect(dialog).toHaveTextContent(/Lucas tem 1\sh livre, e Degradê \+ Barba leva 1\sh\s15\smin/);
    await user.click(within(dialog).getByRole('button', { name: 'Mudar serviços' }));
    await user.click(await screen.findByRole('checkbox', { name: /Barba/, checked: true }));
    await user.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(await screen.findByRole('button', { name: '10:00' })).toBeInTheDocument();
    expect(lastSearch(calls).get('serviceIds')).toBe('3');
  });

  test('sem tempo para tudo, a fila continua possível, e só onde ela existe', async () => {
    const calls = mockApi({
      ...catalog,
      'GET /api/available-times*': {
        closed: false,
        slots: [
          { time: '11:30', status: 'blocked', freeMinutes: 30 },
          { time: '15:00', status: 'occupied', freeMinutes: 30 },
        ],
      },
      'POST /api/waitlist': { position: 2 },
    });
    const user = open(`/booking?service=3,5&barber=2&date=${day}`);
    await user.click(await screen.findByRole('button', { name: /^11:30/ }));
    expect(screen.queryByRole('button', { name: 'Entrar na fila de espera' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Ver outros horários' }));
    await user.click(screen.getByRole('button', { name: /^15:00/ }));
    await user.click(screen.getByRole('button', { name: 'Entrar na fila de espera' }));
    await user.click(await screen.findByRole('button', { name: 'Entrar na fila de espera' }));
    expect(await screen.findByText(/Você é o nº 2/)).toBeInTheDocument();
    expect(find(calls, 'POST', '/api/waitlist')[0].body).toEqual({
      barberId: 2,
      serviceIds: [3, 5],
      date: day,
      time: '15:00',
    });
  });

  test('um serviço que saiu da lista volta à escolha, sem marcar menos', async () => {
    mockApi(catalog);
    open('/booking?service=3,99&barber=2');
    expect(await screen.findByRole('checkbox', { name: /Degradê/ })).toBeChecked();
  });

  test('"Agendar de novo" e remarcar mantêm todos', async () => {
    const both = { ...appointment, service_ids: [3, 5], service_name: 'Degradê + Barba' };
    const calls = mockApi({
      ...catalog,
      'GET /api/appointments/my': [both, { ...both, id: 6, date: yesterday, status: 'completed' }],
    });
    const user = open('/appointments');
    await user.click(await screen.findByRole('button', { name: 'Remarcar' }));
    await screen.findByRole('button', { name: '10:00' });
    expect(lastSearch(calls).get('serviceIds')).toBe('3,5');
    await user.click(screen.getByRole('button', { name: 'Fechar' }));
    await user.click(screen.getByRole('button', { name: 'Histórico' }));
    expect(screen.getByRole('link', { name: 'Agendar de novo' })).toHaveAttribute(
      'href',
      '/booking?service=3,5&barber=2',
    );
  });

  test('o barbeiro também marca vários para o cliente', async () => {
    signIn({ role: 'barber', id: 2 });
    const calls = mockApi({ ...catalog, 'POST /api/appointments/manual': { client: { name: 'João' } } });
    const user = open(`/bookings/new?date=${day}`);
    await user.click(await screen.findByRole('checkbox', { name: /Degradê/ }));
    await user.click(screen.getByRole('checkbox', { name: /Barba/ }));
    expect(screen.getByText(/^Total: R\$\s75,50, 1\sh\s15\smin$/)).toBeInTheDocument();
    await user.type(screen.getByLabelText('Nome do cliente'), 'João');
    await user.click(await screen.findByRole('button', { name: '10:00' }));
    await user.click(screen.getByRole('button', { name: 'Agendar cliente' }));
    await waitFor(() =>
      expect(find(calls, 'POST', '/api/appointments/manual')[0]?.body.serviceIds).toEqual([3, 5]),
    );
  });
});

test('C-02 bloqueado aparece desativado, sem oferecer a fila', async () => {
  mockApi({
    ...dayRoutes,
    'GET /api/services': [{ id: 3, name: 'Corte', price: 50, duration: 45 }],
    'GET /api/users/barbers': [{ id: 2, name: 'Lucas', photoUrl: null }],
    'GET /api/available-times*': {
      closed: false,
      slots: [
        { time: '10:00', status: 'blocked' },
        { time: '11:00', status: 'occupied' },
      ],
    },
  });
  open(`/booking?service=3&barber=2&date=${day}`);
  expect(await screen.findByRole('button', { name: /10:00/ })).toBeDisabled();
  expect(screen.getByRole('button', { name: /11:00.*entrar na fila/ })).toBeEnabled();
});

test('C-03 não compareceu', async () => {
  signIn({ role: 'barber', id: 2 });
  enable('no-show');
  const calls = mockApi({
    ...dayRoutes,
    'GET /api/appointments/schedule/2/date/*': { appointments: [{ ...appointment, date: yesterday }] },
    'PUT /api/appointments/5/status': appointment,
  });
  const user = open(`/agenda?date=${yesterday}`);
  await user.click(await screen.findByRole('button', { name: /Ana Souza/ }));
  await user.click(screen.getByRole('button', { name: 'Não compareceu' }));
  expect(await screen.findByText(/Falta de Ana Souza registrada/)).toBeInTheDocument();
  expect(find(calls, 'PUT', '/api/appointments/5/status')[0].body).toEqual({ status: 'no_show' });
});

test('C-04 aceita a oferta da notificação clicada, não a primeira da lista', async () => {
  const offer = (id, entry) => ({
    id,
    type: 'waitlist_notified',
    status: 'unread',
    title: `Vaga ${entry}`,
    message: 'Abriu uma vaga.',
    created_at: new Date().toISOString(),
    waitlist_entry_id: entry,
  });
  const calls = mockApi({
    'GET /api/notifications': [offer(1, 70), offer(2, 80)],
    'GET /api/notifications/unread': { raw: { unreadCount: 2 } },
  });
  const user = open('/appointments');
  await user.click(await screen.findByRole('button', { name: 'Notificações, 2 não lidas' }));
  const second = (await screen.findByText('Vaga 80')).closest('li');
  await user.click(within(second).getByRole('button', { name: 'Confirmar horário' }));
  await waitFor(() => expect(find(calls, 'PUT', '/api/waitlist/80/accept')).toHaveLength(1));
  expect(find(calls, 'PUT', '/api/waitlist/70')).toHaveLength(0);
});

describe('C-05 lembretes', () => {
  const profile = { name: 'Ana', email: 'ana@test.com', phone: '11988888888' };

  test('se não carregarem, o resto do perfil continua funcionando', async () => {
    mockApi({
      'GET /api/users/profile/preferences': { status: 500, message: 'Falha interna.' },
      'GET /api/users/profile': profile,
    });
    open('/profile');
    expect(await screen.findByLabelText('Nome completo')).toHaveValue('Ana');
    expect(await screen.findByRole('button', { name: /Tentar de novo/ })).toBeInTheDocument();
  });

  test('salvam no servidor', async () => {
    const saved = { leadTimeMinutes: 60, appReminder: true, emailReminder: false };
    const calls = mockApi({
      'GET /api/users/profile/preferences': saved,
      'PUT /api/users/profile/preferences': saved,
      'GET /api/users/profile': profile,
    });
    const user = open('/profile');
    await user.selectOptions(await screen.findByLabelText('Quando avisar'), '1440');
    await user.click(screen.getByRole('button', { name: 'Salvar lembretes' }));
    await waitFor(() =>
      expect(find(calls, 'PUT', '/api/users/profile/preferences')[0]?.body).toEqual({
        ...saved,
        leadTimeMinutes: 1440,
      }),
    );
  });
});

test('C-06 reabrir remove o bloqueio que cobre o horário', async () => {
  signIn({ role: 'barber', id: 2 });
  enable('reopen-slot');
  const calls = mockApi({
    ...dayRoutes,
    'GET /api/appointments/schedule/2/date/*': { appointments: [] },
    'GET /api/unavailabilities/barber/2': [
      { id: 9, start_date: day, end_date: day, start_time: '12:00:00', end_time: '13:00:00' },
    ],
    'DELETE /api/unavailabilities/9': { id: 9 },
  });
  const user = open(`/agenda?date=${day}`);
  await user.click(await screen.findByRole('button', { name: /12:00, bloqueado até 13:00/ }));
  expect(screen.getByText(/das 12:00 às 13:00/)).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Reabrir horário' }));
  await waitFor(() => expect(find(calls, 'DELETE', '/api/unavailabilities/9')).toHaveLength(1));
});

test('C-09 convite que não saiu pode ser reenviado', async () => {
  signIn({ role: 'admin' });
  const calls = mockApi({
    'POST /api/admin/barbers/9/invite': { raw: { inviteSent: true } },
    'POST /api/admin/barbers': { raw: { data: { id: 9, name: 'Lucas' }, inviteSent: false } },
  });
  const user = open('/team/new');
  await user.type(await screen.findByLabelText('Nome completo'), 'Lucas');
  await user.type(screen.getByLabelText('E-mail'), 'lucas@test.com');
  await user.type(screen.getByLabelText('Celular com DDD'), '11988888888');
  await user.click(screen.getByRole('button', { name: 'Cadastrar barbeiro' }));
  await user.click(await screen.findByRole('button', { name: 'Reenviar convite' }));
  expect(await screen.findByText(/O convite foi enviado por e-mail/)).toBeInTheDocument();
  expect(find(calls, 'POST', '/api/admin/barbers')[0].body).not.toHaveProperty('password');
});

test.each([
  [{}, 'E-mail confirmado. Use o endereço novo para entrar.'],
  [{ status: 400, message: 'Link vencido.' }, 'Link vencido.'],
])('C-10 confirmar e-mail responde ao link', async (answer, text) => {
  mockApi({ 'GET /api/auth/confirm-email/abc': answer });
  open('/confirm-email/abc');
  expect(await screen.findByText(text)).toBeInTheDocument();
});

test('C-10 trocar o e-mail envia a senha atual e avisa do link', async () => {
  const profile = { name: 'Ana', email: 'ana@test.com', phone: '11988888888' };
  const calls = mockApi({
    'GET /api/users/profile': profile,
    'PUT /api/users/profile': { ...profile, pendingEmail: 'nova@test.com' },
  });
  const user = open('/profile');
  await user.clear(await screen.findByLabelText('E-mail'));
  await user.type(screen.getByLabelText('E-mail'), 'nova@test.com');
  await user.type(screen.getByLabelText(/Senha atual, para confirmar/), 'Senha@123');
  await user.click(screen.getByRole('button', { name: 'Salvar dados' }));
  expect(await screen.findByText(/Abra o link que enviamos para nova@test.com/)).toBeInTheDocument();
  expect(find(calls, 'PUT', '/api/users/profile')[0].body).toMatchObject({
    email: 'nova@test.com',
    oldPassword: 'Senha@123',
  });
});

describe('C-11 previsto e faturado vêm do servidor', () => {
  const today = (statistics) => ({
    'GET /api/barber/2/dashboard': { appointments: { statistics } },
    'GET /api/appointments/schedule/2/date/*': { appointments: [] },
  });

  beforeEach(() => signIn({ role: 'barber', id: 2 }));

  test('com o faturado, mostra os dois', async () => {
    mockApi(today({ forecastToday: 180, billedToday: 90, remainingToday: 2 }));
    open('/today');
    const section = (await screen.findByRole('heading', { name: 'Seu faturado hoje' })).closest('section');
    expect(section).toHaveTextContent(/R\$\s90.*de R\$\s180 previstos/);
    expect(screen.queryByText(/lucro/i)).not.toBeInTheDocument();
  });

  test('sem ele, o valor aparece como previsto', async () => {
    mockApi(today({ dailyProfit: 180 }));
    open('/today');
    const section = (await screen.findByRole('heading', { name: 'Seu previsto hoje' })).closest('section');
    expect(section).toHaveTextContent(/R\$\s180/);
    expect(screen.queryByText(/faturado/i)).not.toBeInTheDocument();
  });
});

describe('C-12 resumo do chefe', () => {
  const today = { ...appointment, date: todayISO(), time: '09:00:00', status: 'completed' };
  const shop = {
    'GET /api/users/barbers': [{ id: 2, name: 'Lucas Almeida' }],
    'GET /api/appointments/date/*': [today, { ...today, id: 6, status: 'cancelled' }],
    'GET /api/appointments/schedule/2/date/*': { appointments: [] },
    'GET /api/barber-availability/2': dayRoutes['GET /api/barber-availability/2'],
  };
  const section = async (name) => (await screen.findByRole('heading', { name })).closest('section');

  beforeEach(() => signIn({ role: 'admin', id: 9 }));

  test('mostra os valores que o servidor somou', async () => {
    mockApi({
      ...shop,
      'GET /api/admin/summary*': {
        totals: { appointments: 12, completed: 5, remaining: 7, forecast: 540, billed: 225 },
        barbers: [{ id: 2, name: 'Lucas Almeida', forecast: 270, billed: 135 }],
      },
    });
    open('/summary');
    const billing = await section('Faturado hoje');
    expect(billing).toHaveTextContent(/R\$\s225.*de R\$\s540 previstos/);
    expect(within(billing).getByRole('link')).toHaveTextContent(/Lucas.*R\$\s135.*de R\$\s270/);
  });

  test('sem a rota, conta os atendimentos e não inventa valores', async () => {
    mockApi({ ...shop, 'GET /api/admin/summary*': { status: 404, message: 'Rota não encontrada' } });
    open('/summary');
    const billing = await section('Atendimentos de hoje');
    expect(within(billing).getByRole('link')).toHaveTextContent('1 atendido');
    expect(billing).not.toHaveTextContent('R$');
  });
});

test('C-14 só o cliente pode excluir a própria conta', async () => {
  signIn({ role: 'barber', id: 2 });
  mockApi({ 'GET /api/users/profile': { name: 'Lucas', email: 'lucas@test.com', phone: '' } });
  open('/profile');
  expect(await screen.findByLabelText('Nome completo')).toHaveValue('Lucas');
  expect(screen.queryByRole('button', { name: 'Excluir minha conta' })).not.toBeInTheDocument();
});

test('C-14 excluir a conta pede a senha e encerra a sessão', async () => {
  const calls = mockApi({
    'GET /api/users/profile': { name: 'Ana', email: 'ana@test.com', phone: '' },
    'DELETE /api/users/profile': {},
  });
  const user = open('/profile');
  await user.click(await screen.findByRole('button', { name: 'Excluir minha conta' }));
  const dialog = screen.getByRole('dialog');
  await user.click(within(dialog).getByRole('button', { name: 'Excluir minha conta' }));
  expect(await screen.findByText('Digite sua senha para confirmar.')).toBeInTheDocument();
  await user.type(within(dialog).getByLabelText('Sua senha'), 'Senha@123');
  await user.click(within(dialog).getByRole('button', { name: 'Excluir minha conta' }));
  expect(await screen.findByText('Sua conta foi excluída.')).toBeInTheDocument();
  expect(find(calls, 'DELETE', '/api/users/profile')[0].body).toEqual({ password: 'Senha@123' });
  expect(localStorage.getItem('token')).toBeNull();
});

test('C-00 falha de carregamento não vira lista vazia', async () => {
  mockApi({ 'GET /api/appointments/my': { status: 500, message: 'Falha interna.' } });
  open('/appointments');
  expect(await screen.findByText(/Não foi possível carregar/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument();
  expect(screen.queryByText('Nenhum horário marcado')).not.toBeInTheDocument();
});

describe('C-16 paginação', () => {
  /** Responde como a API vai responder: a fatia pedida e o total. */
  const paged = (all) => (body, params) => {
    const [page, limit] = [Number(params.get('page')), Number(params.get('limit'))];
    return {
      raw: { data: all.slice((page - 1) * limit, page * limit), meta: { page, limit, total: all.length } },
    };
  };
  const list = (length, build) => Array.from({ length }, (_, index) => build(index + 1));
  const past = (id) => ({ ...appointment, id, status: 'completed', date: addDays(todayISO(), -id) });

  test('histórico mostra 20 e busca o resto a pedido', async () => {
    const calls = mockApi({ 'GET /api/appointments/my': paged(list(45, past)) });
    const user = open('/appointments');
    await user.click(await screen.findByRole('button', { name: 'Histórico' }));
    expect(await screen.findAllByRole('heading', { level: 3 })).toHaveLength(20);
    await user.click(screen.getByRole('button', { name: 'Mostrar mais' }));
    await waitFor(() => expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(40));
    await user.click(screen.getByRole('button', { name: 'Mostrar mais' }));
    await waitFor(() => expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(45));
    expect(screen.queryByRole('button', { name: 'Mostrar mais' })).not.toBeInTheDocument();
    expect(find(calls, 'GET', '/api/appointments/my').map(({ path }) => path.split('?')[1])).toEqual([
      'page=1&limit=20',
      'page=2&limit=20',
      'page=3&limit=20',
    ]);
  });

  test('o próximo horário aparece mesmo estando na segunda página', async () => {
    const future = list(25, (n) => ({ ...appointment, id: n, date: addDays(todayISO(), 26 - n) }));
    future[24].service_name = 'Barba de amanhã';
    mockApi({ 'GET /api/appointments/my': paged([...future, past(100)]) });
    open('/home');
    expect(await screen.findByText(/Barba de amanhã/)).toBeInTheDocument();
    expect(screen.getByText('Ver mais 24 horários')).toBeInTheDocument();
  });

  test('sem `meta`, a API atual manda tudo e não há o que pedir', async () => {
    const calls = mockApi({ 'GET /api/appointments/my': list(30, past) });
    const user = open('/appointments');
    await user.click(await screen.findByRole('button', { name: 'Histórico' }));
    expect(await screen.findAllByRole('heading', { level: 3 })).toHaveLength(30);
    expect(screen.queryByRole('button', { name: 'Mostrar mais' })).not.toBeInTheDocument();
    expect(find(calls, 'GET', '/api/appointments/my')).toHaveLength(1);
  });

  test('falha ao pedir mais mantém o que já estava na tela', async () => {
    const pages = paged(list(45, past));
    mockApi({
      'GET /api/appointments/my': (body, params) =>
        params.get('page') === '1' ? pages(body, params) : { status: 500, message: 'Falha interna.' },
    });
    const user = open('/appointments');
    await user.click(await screen.findByRole('button', { name: 'Histórico' }));
    await user.click(await screen.findByRole('button', { name: 'Mostrar mais' }));
    expect(await screen.findByText('Falha interna.')).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(20);
  });

  test('o sino conta todas as não lidas, e excluir mantém as páginas abertas', async () => {
    let all = list(50, (id) => ({
      id,
      type: 'info',
      status: 'unread',
      title: `Aviso ${id}`,
      message: 'Texto.',
      created_at: new Date().toISOString(),
    }));
    mockApi({
      'GET /api/notifications/unread': () => ({ raw: { unreadCount: all.length } }),
      'GET /api/notifications': (body, params) => paged(all)(body, params),
      'DELETE /api/notifications/1': () => {
        all = all.slice(1);
        return {};
      },
    });
    const user = open('/appointments');
    await user.click(await screen.findByRole('button', { name: 'Notificações, 50 não lidas' }));
    const dialog = screen.getByRole('dialog');
    await user.click(await within(dialog).findByRole('button', { name: 'Mostrar mais' }));
    await waitFor(() => expect(within(dialog).getAllByRole('listitem')).toHaveLength(40));
    await user.click(within(dialog).getAllByRole('button', { name: 'Excluir notificação' })[0]);
    expect(await within(dialog).findByText('Aviso 41')).toBeInTheDocument();
    expect(within(dialog).queryByText('Aviso 1')).not.toBeInTheDocument();
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(40);
    expect(await screen.findByRole('button', { name: 'Notificações, 49 não lidas' })).toBeInTheDocument();
  });
});

describe('C-08 sessão por cookie', () => {
  const profile = { raw: { user: { id: 1, name: 'Ana Souza', email: 'ana@test.com', role: 'client' } } };
  const nobody = { status: 401, code: 'UNAUTHENTICATED', message: 'Não autenticado' };
  const headersOf = (path) => fetch.mock.calls.find(([url]) => url.startsWith(path))[1].headers;

  beforeEach(() => {
    localStorage.clear();
    enable('cookie-session');
  });

  test('ao abrir, pergunta à API quem está logado e não envia token', async () => {
    mockApi({ 'GET /api/users/profile': profile });
    open('/home');
    expect(await screen.findByRole('heading', { name: 'Olá, Ana' })).toBeInTheDocument();
    expect(headersOf('/api/appointments/my')).not.toHaveProperty('Authorization');
    expect(localStorage).toHaveLength(0);
    expect(sessionStorage).toHaveLength(0);
  });

  test('sem cookie, vai ao login sem dizer que a sessão terminou', async () => {
    mockApi({ 'GET /api/users/profile': nobody });
    open('/home');
    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument();
    expect(screen.queryByText(/sua sessão terminou/i)).not.toBeInTheDocument();
  });

  test('sem conexão ao abrir, oferece tentar de novo em vez de pedir login', async () => {
    let online = false;
    mockApi({
      'GET /api/users/profile': () => (online ? profile : { status: 503, message: 'Fora do ar.' }),
    });
    const user = open('/home');
    expect(await screen.findByText(/Fora do ar/)).toBeInTheDocument();
    online = true;
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByRole('heading', { name: 'Olá, Ana' })).toBeInTheDocument();
  });

  test('entrar envia "manter conectado" e o cabeçalho, sem guardar nada na página', async () => {
    const calls = mockApi({
      'GET /api/users/profile': nobody,
      'POST /api/auth/login': { raw: { token: 'da-transicao', user: { id: 1, name: 'Ana', role: 'client' } } },
    });
    const user = open('/login');
    await user.type(screen.getByLabelText('E-mail'), 'ana@test.com');
    await user.type(screen.getByLabelText('Senha'), 'Senha@123');
    await user.click(screen.getByLabelText('Manter conectado neste aparelho'));
    await user.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByRole('heading', { name: 'Olá, Ana' })).toBeInTheDocument();
    expect(find(calls, 'POST', '/api/auth/login')[0].body).toMatchObject({ remember: true });
    expect(headersOf('/api/auth/login')).toHaveProperty('X-Requested-With', 'barberpro');
    expect(localStorage).toHaveLength(0);
    expect(sessionStorage).toHaveLength(0);
  });

  test('sessão vencida no meio do uso leva ao login com o aviso', async () => {
    mockApi({ 'GET /api/users/profile': profile, 'GET /api/appointments/my': nobody });
    open('/home');
    expect(await screen.findByText('Sua sessão terminou. Entre de novo.')).toBeInTheDocument();
  });

  test('se o servidor não apagar o cookie, a tela não diz que a pessoa saiu', async () => {
    let answer = { status: 503, message: 'Fora do ar.' };
    mockApi({ 'GET /api/users/profile': profile, 'POST /api/auth/logout': () => answer });
    const user = open('/profile');
    await user.click(await screen.findByRole('button', { name: 'Sair da conta' }));
    expect(await screen.findByText('Você ainda não saiu. Fora do ar.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Perfil' })).toBeInTheDocument();
    answer = {};
    await user.click(screen.getByRole('button', { name: 'Sair da conta' }));
    expect(await screen.findByRole('link', { name: 'Criar conta' })).toBeInTheDocument();
  });
});
