/**
 * Abas e ação principal de cada papel. `wideOnly` some da barra do celular, onde só cabem
 * três: o chefe chega à fila pela agenda.
 */
export const NAVIGATION = {
  client: {
    items: [
      { to: '/home', label: 'Início' },
      { to: '/appointments', label: 'Meus horários' },
    ],
    action: { to: '/booking', what: 'horário' },
  },
  barber: {
    items: [
      { to: '/today', label: 'Hoje' },
      { to: '/agenda', label: 'Agenda' },
      { to: '/waitlist', label: 'Fila' },
    ],
    action: { to: '/bookings/new', what: 'cliente' },
  },
  admin: {
    items: [
      { to: '/summary', label: 'Resumo' },
      { to: '/agenda', label: 'Agenda' },
      { to: '/waitlist', label: 'Fila', wideOnly: true },
      { to: '/team', label: 'Equipe' },
    ],
    action: { to: '/bookings/new', what: 'cliente' },
  },
};

export function getHomeRoute(role) {
  return NAVIGATION[role]?.items[0].to || '/login';
}
