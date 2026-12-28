const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function formatMoney(value) {
  return money.format(Number(value) || 0);
}

/** Preço de serviço: "R$ 45", com centavos só quando existem. */
export function formatPrice(value) {
  return formatMoney(value).replace(/,00$/, '');
}

/** Com espaços que não quebram: o número e a unidade ficam sempre na mesma linha. */
export function formatDuration(minutes) {
  const total = Number(minutes) || 0;
  if (total < 60) return `${total}\u00a0min`;
  const rest = total % 60;
  return rest ? `${Math.floor(total / 60)}\u00a0h\u00a0${rest}\u00a0min` : `${total / 60}\u00a0h`;
}

export function onlyDigits(value) {
  return String(value || '').replace(/\D/g, '');
}

/** Formata enquanto a pessoa digita: "(11) 98888-8888". */
export function formatPhone(value) {
  const digits = onlyDigits(value).slice(0, 11);
  if (digits.length <= 2) return digits;
  const split = digits.length > 10 ? 7 : 6;
  const start = `(${digits.slice(0, 2)}) ${digits.slice(2, split)}`;
  return digits.length > split ? `${start}-${digits.slice(split)}` : start;
}

export function isValidPhone(value) {
  const { length } = onlyDigits(value);
  return length === 10 || length === 11;
}

export function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value).trim());
}

export function firstName(name) {
  return String(name || '').trim().split(/\s+/)[0] || '';
}

export function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (parts[0][0] + last).toUpperCase();
}

export function plural(count, one, many) {
  return `${count} ${count === 1 ? one : many}`;
}
