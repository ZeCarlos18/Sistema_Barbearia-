import { useCallback, useEffect, useState } from 'react';

/**
 * Busca dados e guarda o resultado com o erro separado da lista vazia.
 * `load` precisa vir de useCallback: quando ele muda, a busca refaz.
 * Em `reload`, os dados atuais continuam na tela até os novos chegarem.
 */
export default function useAsync(load) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState({ load: null, attempt: -1, data: null, error: null });

  useEffect(() => {
    let active = true;
    Promise.resolve()
      .then(load)
      .then(
        (data) => active && setResult({ load, attempt, data, error: null }),
        (error) => active && setResult({ load, attempt, data: null, error }),
      );
    return () => {
      active = false;
    };
  }, [load, attempt]);

  const reload = useCallback(() => setAttempt((current) => current + 1), []);
  const current = result.load === load;
  const done = current && result.attempt === attempt;

  return {
    data: current ? result.data : null,
    error: done ? result.error : null,
    loading: !done,
    reload,
  };
}
