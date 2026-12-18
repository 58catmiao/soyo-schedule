import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/** 走到下一分钟边界再刷新。后台停表，回前台立即校时。 */
export function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function tick() {
      const date = new Date();
      setNow(date);
      timer = setTimeout(tick, 60_000 - date.getTime() % 60_000 + 30);
    }
    tick();
    const sub = AppState.addEventListener('change', (state) => {
      clearTimeout(timer);
      if (state === 'active') tick();
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, []);
  return now;
}
