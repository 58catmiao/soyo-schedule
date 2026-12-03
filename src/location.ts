import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * 定位：天气要知道在哪个城市。
 *
 * 用户选的是「系统定位自动」：问一次前台权限，拿到坐标就存二十分钟。
 * 拿不到（拒绝授权、模拟器没定位、网页端被拦）就退回学校所在位置——
 * 天气这东西错一个街区没影响，但为空会让提醒卡少掉一行。
 *
 * expo-location 是原生模块：这里用 require 兜一层，万一装的是没带这个模块的旧包，
 * 也只是没有天气，不会白屏。
 */

export interface Coords {
  lat: number;
  lon: number;
}

/** 郑州大学主校区；没有定位权限时用它兜底 */
export const FALLBACK_COORDS: Coords = { lat: 34.817, lon: 113.53 };

const CACHE_KEY = 'soyo.coords.v1';
const TTL_MS = 20 * 60 * 1000;

type LocationModule = typeof import('expo-location');

function loadLocationModule(): LocationModule | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-location') as LocationModule;
  } catch {
    return null;
  }
}

/** 存下来的坐标还新鲜就直接用，省一次定位（也省电） */
async function cachedCoords(now: number): Promise<Coords | null> {
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { lat: number; lon: number; at: number };
    if (typeof parsed.lat !== 'number' || typeof parsed.lon !== 'number') return null;
    if (now - parsed.at > TTL_MS) return null;
    return { lat: parsed.lat, lon: parsed.lon };
  } catch {
    return null;
  }
}

/**
 * 当前坐标。永远有返回值：最差也是学校。
 * 第二个返回值说明「是不是真拿到了定位」，设置页用它决定要不要提示开权限。
 */
export async function currentCoords(now = Date.now()): Promise<{ coords: Coords; located: boolean }> {
  const cached = await cachedCoords(now);
  if (cached) return { coords: cached, located: true };

  const Location = loadLocationModule();
  if (!Location) return { coords: FALLBACK_COORDS, located: false };

  try {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (!permission.granted) return { coords: FALLBACK_COORDS, located: false };

    const last = await Location.getLastKnownPositionAsync();
    const position =
      last ??
      (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }));
    const coords: Coords = { lat: position.coords.latitude, lon: position.coords.longitude };
    await AsyncStorage.setItem(CACHE_KEY, JSON.stringify({ ...coords, at: now })).catch(() => {});
    return { coords, located: true };
  } catch {
    return { coords: FALLBACK_COORDS, located: false };
  }
}
