import useAsync from '../hooks/useAsync';
import { getBarbers } from '../services/bookingService';
import { SelectField } from './ui/Field';
import { LoadError } from './ui/States';

/** Escolha do barbeiro nas telas do chefe. Começa vazia de propósito. */
export default function BarberSelect({ value, onChange, error }) {
  const state = useAsync(getBarbers);
  if (state.error) return <LoadError error={state.error} onRetry={state.reload} />;

  return (
    <SelectField
      label="Barbeiro"
      value={state.data ? value : ''}
      disabled={!state.data}
      error={error}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="">{state.data ? 'Selecione o barbeiro' : 'Carregando'}</option>
      {(state.data || []).map((barber) => (
        <option key={barber.id} value={barber.id}>
          {barber.name}
        </option>
      ))}
    </SelectField>
  );
}
