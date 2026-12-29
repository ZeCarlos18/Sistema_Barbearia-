import { createContext, useContext } from 'react';

/** Com token, quem está logado já se sabe ao abrir: não há o que esperar. */
export const SessionCheckContext = createContext({ loading: false, error: null });

export const useSessionCheck = () => useContext(SessionCheckContext);
