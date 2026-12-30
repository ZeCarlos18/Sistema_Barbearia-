/**
 * Telas prontas que ainda esperam algo do servidor.
 * Ligue pela variável VITE_FEATURES (lista separada por vírgula) quando chegar.
 */
export const FEATURES = {
  noShow: 'no-show', // C-03. O banco precisa aceitar o status antes: `npm run setup` na API.
  reopenSlot: 'reopen-slot', // C-06
  // C-08. Antes de ligar, o vercel.json precisa encaminhar /api/(.*) para a API.
  cookieSession: 'cookie-session',
};

export function isEnabled(feature) {
  return String(import.meta.env.VITE_FEATURES || '')
    .split(',')
    .map((name) => name.trim())
    .includes(feature);
}
