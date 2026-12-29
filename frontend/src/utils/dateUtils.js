/**
 * Datas do sistema são dias de calendário ("YYYY-MM-DD") e horas de relógio ("HH:MM").
 * Nunca passe um dia direto para `new Date(texto)`: o navegador lê como UTC e muda o dia.
 */
const pad = (number) => String(number).padStart(2, '0');

export function toISODate(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function todayISO() {
  return toISODate(new Date());
}

/** Aceita "2026-12-29" e "2026-12-29T03:00:00.000Z" e devolve só o dia. */
export function toDay(value) {
  return value ? String(value).slice(0, 10) : '';
}

/** Aceita "10:00" e "10:00:00" e devolve "10:00". */
export function toTime(value) {
  return value ? String(value).slice(0, 5) : '';
}

export function parseDay(iso) {
  const [year, month, day] = toDay(iso).split('-').map(Number);
  return new Date(year, month - 1, day);
}

export function parseMoment(iso, time) {
  const date = parseDay(iso);
  const [hours, minutes] = toTime(time || '00:00').split(':').map(Number);
  date.setHours(hours, minutes, 0, 0);
  return date;
}

export function addDays(iso, amount) {
  const date = parseDay(iso);
  date.setDate(date.getDate() + amount);
  return toISODate(date);
}

export function isPast(iso, time) {
  return parseMoment(iso, time) < new Date();
}

export function hoursUntil(iso, time) {
  return (parseMoment(iso, time) - new Date()) / 3600000;
}

const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const format = (iso, options) => new Intl.DateTimeFormat('pt-BR', options).format(parseDay(iso));

/** "05/12" */
export function formatShortDay(iso) {
  return format(iso, { day: '2-digit', month: '2-digit' });
}

/** "Terça-feira, 29 de dezembro" */
export function formatLongDay(iso) {
  return capitalize(format(iso, { weekday: 'long', day: 'numeric', month: 'long' }));
}

/** "Hoje", "Amanhã" ou "Ter., 29 de dez." */
export function formatRelativeDay(iso) {
  const day = toDay(iso);
  if (day === todayISO()) return 'Hoje';
  if (day === addDays(todayISO(), 1)) return 'Amanhã';
  return capitalize(format(day, { weekday: 'short', day: 'numeric', month: 'short' }));
}

/** "Hoje, 29 de dezembro", "Amanhã, 30 de dezembro" ou "Sábado, 2 de janeiro", como sai no bilhete. */
export function formatTicketDay(iso) {
  const day = toDay(iso);
  const relative = { [todayISO()]: 'Hoje', [addDays(todayISO(), 1)]: 'Amanhã' }[day];
  const weekday = relative || capitalize(format(day, { weekday: 'long' }).replace('-feira', ''));
  return `${weekday}, ${format(day, { day: 'numeric', month: 'long' })}`;
}

/** "Terça, 29", título da agenda. */
export function formatDayTitle(iso) {
  const weekday = capitalize(format(iso, { weekday: 'long' }).replace('-feira', ''));
  return `${weekday}, ${parseDay(iso).getDate()}`;
}

/** "12 de dezembro", com o ano só quando não é o atual. */
export function formatPlainDay(iso) {
  const sameYear = toDay(iso).slice(0, 4) === todayISO().slice(0, 4);
  return format(iso, { day: 'numeric', month: 'long', ...(!sameYear && { year: 'numeric' }) });
}

/** "9:00" em vez de "09:00:00", para mostrar na tela. */
export function formatTime(value) {
  return toTime(value).replace(/^0/, '');
}

/** "Dezembro de 2026" */
export function formatMonth(iso) {
  return capitalize(format(iso, { month: 'long', year: 'numeric' }));
}

export function formatWeekday(iso) {
  return capitalize(format(iso, { weekday: 'short' }).replace('.', ''));
}

/** Os sete dias (domingo a sábado) da semana que contém o dia. */
export function weekDays(iso) {
  const start = addDays(iso, -parseDay(iso).getDay());
  return Array.from({ length: 7 }, (_, index) => addDays(start, index));
}

/** As semanas inteiras que cobrem o mês do dia informado. */
export function monthDays(iso) {
  const day = parseDay(iso);
  const first = toISODate(new Date(day.getFullYear(), day.getMonth(), 1));
  const last = toISODate(new Date(day.getFullYear(), day.getMonth() + 1, 0));
  const days = [];
  for (let week = weekDays(first)[0]; week <= last; week = addDays(week, 7)) {
    days.push(...weekDays(week));
  }
  return days;
}

export function addMonths(iso, amount) {
  const day = parseDay(iso);
  return toISODate(new Date(day.getFullYear(), day.getMonth() + amount, 1));
}

/** Para instantes (criação de notificação), não para dias de agenda. */
export function timeAgo(instant) {
  const minutes = Math.floor((Date.now() - new Date(instant)) / 60000);
  if (minutes < 1) return 'agora';
  if (minutes < 60) return `há ${minutes} min`;
  if (minutes < 1440) return `há ${Math.floor(minutes / 60)} h`;
  const days = Math.floor(minutes / 1440);
  return days === 1 ? 'há 1 dia' : `há ${days} dias`;
}
