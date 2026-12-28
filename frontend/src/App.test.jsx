import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from './App';
import { mockApi, signIn } from './test/api';

const open = (path) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  );

beforeEach(() => vi.spyOn(window, 'scrollTo').mockImplementation(() => {}));
afterEach(() => vi.restoreAllMocks());

test('a abertura oferece criar conta e entrar', () => {
  open('/');
  expect(screen.getByRole('link', { name: 'Criar conta' })).toHaveAttribute('href', '/register');
  expect(screen.getByRole('link', { name: 'Entrar' })).toHaveAttribute('href', '/login');
});

test('sem sessão, uma tela interna leva ao login sem dizer que a sessão terminou', async () => {
  open('/home');
  expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeInTheDocument();
  expect(screen.queryByText(/sua sessão terminou/i)).not.toBeInTheDocument();
});

test.each([
  ['client', '/team', /^Olá/],
  ['barber', '/team/new', 'Hoje'],
  ['admin', '/today', 'Resumo de hoje'],
])('%s que abre %s volta ao próprio início', async (role, path, title) => {
  signIn({ role });
  mockApi({
    'GET /api/barber/1/dashboard': { appointments: { statistics: { dailyProfit: 0 } } },
    'GET /api/appointments/schedule/1/date/*': { appointments: [] },
    'GET /api/admin/summary*': { totals: { appointments: 0, completed: 0, remaining: 0 }, barbers: [] },
  });
  open(path);
  expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument();
});

test('os endereços da versão anterior continuam funcionando', async () => {
  signIn({ role: 'admin' });
  mockApi({ 'GET /api/admin/barbers': [] });
  open('/dashboard-barbeiro');
  expect(await screen.findByRole('heading', { level: 1, name: 'Equipe' })).toBeInTheDocument();
});

test('um 401 limpa a sessão e explica no login', async () => {
  signIn({ role: 'client' });
  mockApi({ 'GET /api/appointments/my': { status: 401, message: 'Token inválido' } });
  open('/appointments');
  expect(await screen.findByText('Sua sessão terminou. Entre de novo.')).toBeInTheDocument();
  expect(localStorage.getItem('token')).toBeNull();
});
