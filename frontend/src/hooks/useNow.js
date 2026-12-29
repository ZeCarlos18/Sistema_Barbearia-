import { useEffect, useState } from 'react';
import { toISODate } from '../utils/dateUtils';

const REFRESH = 10000;

function read() {
  const now = new Date();
  const minutes = String(now.getMinutes()).padStart(2, '0');
  return `${toISODate(now)} ${now.getHours()}:${minutes}`;
}

/** Dia e hora de agora. A tela só redesenha quando o minuto muda. */
export default function useNow() {
  const [now, setNow] = useState(read);

  useEffect(() => {
    const timer = setInterval(() => setNow(read()), REFRESH);
    return () => clearInterval(timer);
  }, []);

  const [day, time] = now.split(' ');
  return { day, time };
}
