import { useEffect, useState } from 'react';
import { getLocalIsoDate } from '../utils/format';

/**
 * Restituisce la data locale corrente in formato `YYYY-MM-DD` aggiornandosi
 * automaticamente allo scoccare della mezzanotte locale e quando l'app torna
 * in primo piano (utile su Android/WebView dove i timer in background sono sospesi).
 */
export function useTodayIso(): string {
  const [todayIso, setTodayIso] = useState<string>(() => getLocalIsoDate());

  useEffect(() => {
    let timer: number | null = null;

    const scheduleMidnight = () => {
      if (timer !== null) window.clearTimeout(timer);
      const now = new Date();
      const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 250);
      const delay = Math.max(1000, nextMidnight.getTime() - now.getTime());
      timer = window.setTimeout(() => {
        setTodayIso(getLocalIsoDate());
        scheduleMidnight();
      }, delay);
    };

    const syncNow = () => {
      setTodayIso((prev) => {
        const next = getLocalIsoDate();
        return prev === next ? prev : next;
      });
      scheduleMidnight();
    };

    scheduleMidnight();
    window.addEventListener('focus', syncNow);
    document.addEventListener('visibilitychange', syncNow);
    return () => {
      if (timer !== null) window.clearTimeout(timer);
      window.removeEventListener('focus', syncNow);
      document.removeEventListener('visibilitychange', syncNow);
    };
  }, []);

  return todayIso;
}
