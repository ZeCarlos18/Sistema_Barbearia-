import { useCallback, useRef, useState } from 'react';
import useAsync from './useAsync';
import useSubmit from './useSubmit';

const never = () => false;

/** Entre uma página e outra pode chegar item novo, que empurra os demais: descarta os repetidos. */
function join(first, second) {
  const known = new Set(first.items.map((item) => item.id));
  return { ...second, items: [...first.items, ...second.items.filter((item) => !known.has(item.id))] };
}

/**
 * Lista carregada em páginas. `loadPage` recebe o número da página (ver fetchPage) e
 * `needsMore`, os itens já carregados: enquanto responder true, a próxima página vem junto.
 * Em `reload`, volta tudo o que já estava na tela. As duas funções precisam ser estáveis.
 */
export default function usePagedList(loadPage, needsMore = never) {
  const shown = useRef(1);
  const load = useCallback(async () => {
    let list = await loadPage(1);
    while (list.hasMore && (list.page < shown.current || needsMore(list.items))) {
      list = join(list, await loadPage(list.page + 1));
    }
    shown.current = list.page;
    return list;
  }, [loadPage, needsMore]);
  const base = useAsync(load);

  // Páginas pedidas pela pessoa valem até a próxima recarga, que já as inclui.
  const [extended, setExtended] = useState({ base: null, list: null });
  const list = extended.list && extended.base === base.data ? extended.list : base.data;

  const more = useSubmit(async () => {
    const next = join(list, await loadPage(list.page + 1));
    shown.current = next.page;
    setExtended({ base: base.data, list: next });
  });

  return { ...base, data: list, loadMore: more.submit, loadingMore: more.pending, moreError: more.error };
}
