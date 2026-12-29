import { beforeEach, describe, expect, test, vi } from 'vitest';
import {
  addDays,
  formatLongDay,
  formatRelativeDay,
  formatShortDay,
  isPast,
  monthDays,
  toDay,
  todayISO,
  toTime,
  weekDays,
} from './dateUtils';
import { formatDuration, formatPhone, initials, isValidPhone } from './format';
import { isValidPassword } from './passwordPolicy';
import {
  buildDay,
  buildDaySlots,
  describeDay,
  describeWeek,
  findBlock,
  firstOpenDay,
  formatHour,
  mergeDay,
  freeFrom,
  gapLength,
  mergeFree,
  readWorkingHours,
  visitState,
} from './schedule';
import { getStoredUser, saveSession, updateSession } from './session';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 29, 10, 15)); // terça-feira
});

describe('datas', () => {
  test('o dia não muda com o fuso', () => {
    expect(toDay('2026-12-05T03:00:00.000Z')).toBe('2026-12-05');
    expect(formatShortDay('2026-12-05')).toBe('05/12');
    expect(formatLongDay('2026-12-05')).toBe('Sábado, 5 de dezembro');
  });

  test('perto da meia-noite, hoje é o dia do relógio local', () => {
    vi.setSystemTime(new Date(2026, 11, 29, 23, 50));
    expect(todayISO()).toBe('2026-12-29');
  });

  test('textos relativos, virada de mês e hora sem segundos', () => {
    expect(formatRelativeDay('2026-12-29')).toBe('Hoje');
    expect(formatRelativeDay('2026-12-30')).toBe('Amanhã');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(toTime('10:00:00')).toBe('10:00');
  });

  test('semana começa no domingo e o mês vem em semanas inteiras', () => {
    expect(weekDays('2026-12-29')[0]).toBe('2026-12-27');
    expect(monthDays('2026-12-15').length % 7).toBe(0);
    expect(monthDays('2026-12-15')).toContain('2026-12-31');
  });

  test('horário passado', () => {
    expect(isPast('2026-12-29', '10:00')).toBe(true);
    expect(isPast('2026-12-29', '10:30')).toBe(false);
  });
});

describe('formatos', () => {
  test('telefone, duração e iniciais', () => {
    expect(formatPhone('11988888888')).toBe('(11) 98888-8888');
    expect(formatPhone('1133334444')).toBe('(11) 3333-4444');
    expect(isValidPhone('(11) 9888')).toBe(false);
    expect(formatDuration(90)).toBe('1\u00a0h\u00a030\u00a0min');
    expect(initials('Ana Maria Souza')).toBe('AS');
    expect(initials('')).toBe('?');
  });

  test.each([
    ['Senha@123', true],
    ['senha@123', false],
    ['Senha1234', false],
    ['Se@1', false],
  ])('senha %s: %s', (password, valid) => expect(isValidPassword(password)).toBe(valid));
});

describe('horários do dia', () => {
  const hours = readWorkingHours({ available_days: '[1,2,3]', start_time: '09:00:00', end_time: '12:00:00' });

  test('sem slots na resposta, o que não está livre vira lista de espera', () => {
    const day = buildDaySlots({ day: '2026-12-30', hours, response: { availableTimes: ['09:00'] } });
    expect(day.slots).toHaveLength(6);
    expect(day.slots[0]).toEqual({ time: '09:00', status: 'available' });
    expect(day.slots[1].status).toBe('occupied');
  });

  test('dia lotado continua com os horários para entrar na fila', () => {
    const day = buildDaySlots({ day: '2026-12-30', hours, response: { availableTimes: [] } });
    expect(day.closed).toBe(false);
    expect(day.slots.every((slot) => slot.status === 'occupied')).toBe(true);
  });

  test('usa slots e closed do contrato C-02 quando vierem', () => {
    const slots = [{ time: '10:00', status: 'blocked' }];
    expect(buildDaySlots({ day: '2026-12-30', hours, response: { slots } }).slots).toEqual(slots);
    expect(buildDaySlots({ day: '2026-12-30', hours, response: { closed: true } }).closed).toBe(true);
  });

  test('esconde o que já passou e fecha o dia sem expediente', () => {
    const today = buildDaySlots({ day: '2026-12-29', hours, response: { availableTimes: [] } });
    expect(today.slots[0].time).toBe('10:30');
    expect(buildDaySlots({ day: '2026-12-31', hours, response: { availableTimes: [] } }).closed).toBe(true);
  });

  test('primeiro dia aberto pula folga e expediente encerrado', () => {
    expect(firstOpenDay(hours)).toBe('2026-12-29');
    vi.setSystemTime(new Date(2026, 11, 30, 13, 0));
    expect(firstOpenDay(hours)).toBe('2027-01-04');
  });

  test('bloqueio com hora não inclui o fim; sem hora vale o dia todo', () => {
    const dates = { start_date: '2026-12-30T03:00:00.000Z', end_date: '2026-12-30T03:00:00.000Z' };
    const lunch = { ...dates, start_time: '12:00:00', end_time: '13:00:00' };
    expect(findBlock([lunch], '2026-12-30', '12:30')).toBe(lunch);
    expect(findBlock([lunch], '2026-12-30', '13:00')).toBeUndefined();
    const slot = { ...dates, start_time: '15:00:00', end_time: '15:00:00' };
    expect(findBlock([slot], '2026-12-30', '15:00')).toBe(slot);
    expect(findBlock([slot], '2026-12-30', '15:30')).toBeUndefined();
    expect(findBlock([{ ...dates, start_time: null, end_time: null }], '2026-12-30', '18:00')).toBeDefined();
  });
});

describe('sessão', () => {
  const user = { id: 1, name: 'Ana', role: 'client' };

  test('"manter conectado" escolhe onde guardar', () => {
    saveSession({ token: 'a', user, remember: false });
    expect(localStorage.getItem('token')).toBeNull();
    saveSession({ token: 'b', user, remember: true });
    expect(localStorage.getItem('token')).toBe('b');
    expect(sessionStorage.getItem('token')).toBeNull();
  });

  test('atualiza o nome no mesmo lugar e recusa papel desconhecido', () => {
    saveSession({ token: 'a', user, remember: false });
    updateSession({ user: { name: 'Ana Souza' } });
    expect(getStoredUser()).toEqual({ ...user, name: 'Ana Souza' });
    saveSession({ token: 'a', user: { ...user, role: 'dono' }, remember: true });
    expect(getStoredUser()).toBeNull();
  });
});

test('o dia junta confirmados da agenda e encerrados do painel, sem repetir', () => {
  const schedule = [{ id: 2, time: '18:00:00', status: 'confirmed', date: '2026-12-27' }];
  const today = [
    { id: 1, time: '10:00:00', status: 'completed', date: '2026-12-27T03:00:00.000Z' },
    { id: 2, time: '18:00:00', status: 'confirmed', date: '2026-12-27T03:00:00.000Z' },
    { id: 3, time: '11:00:00', status: 'completed', date: '2026-12-28T03:00:00.000Z' },
    { id: 4, time: '12:00:00', status: 'cancelled', date: '2026-12-27T03:00:00.000Z' },
  ];
  const merged = mergeDay(schedule, today, '2026-12-27');
  expect(merged.map((item) => item.id)).toEqual([1, 2]);
  expect(mergeDay(schedule, [], '2026-12-27')).toHaveLength(1);
});

describe('o dia do barbeiro', () => {
  const date = '2026-12-29';
  const hours = { days: [], start: '09:00', end: '13:00' };
  const visit = (id, time, status = 'confirmed') => ({
    id,
    date,
    time,
    status,
    service_duration: 45,
    user_name: `Cliente ${id}`,
  });

  test('esconde a meia hora ocupada, junta o bloqueio e separa o que passou', () => {
    const block = { start_date: date, end_date: date, start_time: '11:30:00', end_time: '12:00:00' };
    const items = buildDay({ date, hours, blocks: [block], appointments: [visit(1, '10:00:00')] });
    expect(items.map(({ kind, time, end }) => `${kind} ${time} ${end}`)).toEqual([
      'past 09:00 09:30',
      'past 09:30 10:00',
      'visit 10:00 10:45',
      'free 11:00 11:30',
      'block 11:30 12:00',
      'free 12:00 12:30',
      'free 12:30 13:00',
    ]);
  });

  test('o vago vai até o próximo cliente', () => {
    const items = buildDay({ date, hours, blocks: [], appointments: [visit(1, '12:00:00')] });
    const gap = mergeFree(items).find(({ kind }) => kind === 'free');
    expect(gap).toMatchObject({ time: '10:30', end: '12:00', next: { appointment: { id: 1 } } });
  });

  test('quanto tempo livre há a partir de cada horário', () => {
    const items = buildDay({ date, hours, blocks: [], appointments: [visit(1, '12:15:00')] });
    expect(gapLength(freeFrom(items, '10:30'))).toBe('1\u00a0h\u00a045\u00a0min');
    expect(gapLength(freeFrom(items, '12:00'))).toBe('15\u00a0min');
  });

  test('situação de cada atendimento', () => {
    const day = [
      visit(1, '09:00:00', 'completed'),
      visit(2, '09:15:00'),
      visit(3, '10:00:00'),
      visit(4, '11:00:00'),
      visit(5, '09:00:00', 'no_show'),
    ];
    expect(day.map(visitState)).toEqual(['done', 'late', 'now', 'next', 'missed']);
    expect(describeDay(day)).toBe('1 atendido, 1 a concluir, 1 agora, 1 por vir, 1 falta');
  });
});

test('dias e horas de atendimento por extenso', () => {
  expect(describeWeek([1, 2, 3, 4, 5, 6])).toBe('de segunda a sábado');
  expect(describeWeek([0, 1, 2, 3, 4, 5, 6])).toBe('todos os dias');
  expect(describeWeek([2, 4, 6])).toBe('terça, quinta e sábado');
  expect(describeWeek([5])).toBe('sexta');
  expect(['09:00', '13:30', '19:00'].map(formatHour)).toEqual(['9h', '13h30', '19h']);
});
