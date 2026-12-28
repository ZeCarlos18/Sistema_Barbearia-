import { createContext, useContext } from 'react';

export const ToastContext = createContext(() => {});

/** Devolve `show(texto, tom)`, para avisar o resultado de uma ação. */
export function useToast() {
  return useContext(ToastContext);
}
