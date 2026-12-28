import { useCallback } from 'react';
import useAsync from '../../hooks/useAsync';
import { getDaySlots } from '../../services/availabilityService';
import { formatLongDay } from '../../utils/dateUtils';
import { AsyncView, EmptyState } from '../ui/States';
import SlotGrid from './SlotGrid';

/** Busca e mostra os horários de um barbeiro num dia. */
export default function DaySlots({ barberId, serviceId, date, hours, value, onSelect, onWaitlist }) {
  const load = useCallback(
    () => getDaySlots({ barberId, serviceId, date, hours }),
    [barberId, serviceId, date, hours],
  );
  const state = useAsync(load);

  return (
    <AsyncView state={state} rows={4}>
      {({ closed, slots }) =>
        closed || slots.length === 0 ? (
          <EmptyState title={closed ? 'Sem atendimento neste dia' : 'Sem horários neste dia'}>
            {formatLongDay(date)} não tem horário para marcar. Escolha outro dia no calendário.
          </EmptyState>
        ) : (
          <SlotGrid slots={slots} value={value} onSelect={onSelect} onWaitlist={onWaitlist} />
        )
      }
    </AsyncView>
  );
}
