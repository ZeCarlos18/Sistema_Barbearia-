/**
 * Telas prontas cuja rota ainda não está publicada na API.
 * Ligue pela variável VITE_FEATURES (lista separada por vírgula) quando a rota chegar.
 */
export const FEATURES = {
  reschedule: 'reschedule', // C-01
  noShow: 'no-show', // C-03
  reminders: 'reminders', // C-05
  reopenSlot: 'reopen-slot', // C-06
  account: 'account', // C-14
  // C-08. Antes de ligar, o vercel.json precisa encaminhar /api/(.*) para a API.
  cookieSession: 'cookie-session',
};

export function isEnabled(feature) {
  return String(import.meta.env.VITE_FEATURES || '')
    .split(',')
    .map((name) => name.trim())
    .includes(feature);
}
