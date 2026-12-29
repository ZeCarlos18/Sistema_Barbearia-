import { useLayoutEffect, useRef } from 'react';

const still = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Quando a ordem da lista muda, cada item desliza do lugar antigo para o novo. */
export default function useSlide(order) {
  const list = useRef(null);
  const tops = useRef(new Map());

  useLayoutEffect(() => {
    const next = new Map();
    [...list.current.children].forEach((item, index) => {
      const top = item.offsetTop;
      const from = tops.current.get(order[index].id) ?? top;
      next.set(order[index].id, top);
      if (from !== top && !still()) {
        item.animate?.([{ transform: `translateY(${from - top}px)` }, { transform: 'none' }], {
          duration: 240,
          easing: 'ease-out',
        });
      }
    });
    tops.current = next;
  }, [order]);

  return list;
}
