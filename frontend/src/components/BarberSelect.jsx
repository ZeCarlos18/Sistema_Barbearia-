import { SelectField } from './ui/Field';
import { LoadError } from './ui/States';

/**
 * Escolha do barbeiro nas telas do chefe. `state` é o useAsync com a lista.
 * `boxed`: só a caixa, sem o nome do campo à vista, para ficar ao lado do título.
 */
export default function BarberSelect({ state, value, onChange, error, boxed = false }) {
  if (state.error) return <LoadError error={state.error} onRetry={state.reload} />;

  return (
    <SelectField
      label="Barbeiro"
      value={state.data ? value : ''}
      disabled={!state.data}
      error={error}
      boxed={boxed}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="" disabled>
        {state.data ? 'Selecione o barbeiro' : 'Carregando'}
      </option>
      {(state.data || []).map((barber) => (
        <option key={barber.id} value={barber.id}>
          {barber.name}
        </option>
      ))}
    </SelectField>
  );
}
