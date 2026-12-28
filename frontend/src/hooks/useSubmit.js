import { useCallback, useState } from 'react';

/** Envio de formulário ou ação: evita clique duplo e guarda a mensagem de erro. */
export default function useSubmit(action) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  const submit = useCallback(
    async (...args) => {
      setPending(true);
      setError('');
      try {
        return await action(...args);
      } catch (failure) {
        setError(failure.message);
        return undefined;
      } finally {
        setPending(false);
      }
    },
    [action],
  );

  return { submit, pending, error, setError };
}
