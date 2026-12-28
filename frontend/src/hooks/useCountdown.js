import { useEffect, useState } from 'react';

const secondsLeft = (instant) => Math.max(0, Math.floor((new Date(instant) - Date.now()) / 1000));

/** Segundos que faltam até o instante, atualizados a cada segundo. */
export default function useCountdown(instant) {
  const [seconds, setSeconds] = useState(() => secondsLeft(instant));

  useEffect(() => {
    const timer = setInterval(() => setSeconds(secondsLeft(instant)), 1000);
    return () => clearInterval(timer);
  }, [instant]);

  return seconds;
}
