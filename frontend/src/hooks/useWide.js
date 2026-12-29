import { useSyncExternalStore } from 'react';

/** Mesma largura em que o CSS passa do celular para o computador. */
const query = () => window.matchMedia?.('(min-width: 1024px)');

function subscribe(onChange) {
  const media = query();
  media?.addEventListener('change', onChange);
  return () => media?.removeEventListener('change', onChange);
}

/** Só para quando a tela larga mostra outro conteúdo. Mudança de aparência fica no CSS. */
export default function useWide() {
  return useSyncExternalStore(subscribe, () => Boolean(query()?.matches));
}
