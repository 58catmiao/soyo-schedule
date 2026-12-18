import { useEffect, useState } from 'react';
import { deviceCoords, FALLBACK_COORDS } from '../location';
import { fetchWeather, freshWeather, loadCachedWeather, reminderLine, saveWeather, Weather } from '../weather';
import { toISODate } from '../schedule';

export function useWeather(now: Date, enabled: boolean, local: boolean) {
  const [sample, setSample] = useState<{ weather: Weather; local: boolean }>();
  const day = toISODate(now);
  const hour = now.getHours();
  const weather = sample?.local === local && freshWeather(sample.weather, now) ? sample.weather : null;

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    async function refresh() {
      const coords = local ? await deviceCoords() : FALLBACK_COORDS;
      if (cancelled || !coords) return;
      const cached = await loadCachedWeather(local);
      if (cancelled) return;
      if (cached) {
        setSample({ weather: cached, local });
        if (Date.now() - cached.fetchedAt < 3_600_000) return;
      }
      const result = await fetchWeather(coords);
      if (cancelled) return;
      setSample({ weather: result, local });
      await saveWeather(result, local);
    }
    void refresh().catch(() => {});
    return () => { cancelled = true; };
  }, [enabled, local, day, hour]);
  return reminderLine(weather);
}
