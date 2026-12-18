import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  freshWeather,
  Weather,
  WeatherSample,
  buildWeather,
  HourPoint,
} from './weatherText';

/**
 * 取今天的天气并缓存。
 *
 * 数据源用 Open-Meteo：不用申请 key、不用登录，一个 GET 就能拿到今天的温度、
 * 天气码、湿度和逐时温度。只取「今天」这一天——提醒卡只在当天出现，历史天气没处用。
 *
 * 怎么说话（文案、建议、插画归属）全在 `weatherText.ts`，那边是纯函数、能跑测试；
 * 这里只管网络和缓存。
 */

export * from './weatherText';

const cacheKey = (local: boolean) => local ? 'soyo.weather.local.v2' : 'soyo.weather.campus.v2';

export async function loadCachedWeather(local: boolean, now = Date.now()): Promise<Weather | null> {
  try {
    const raw = await AsyncStorage.getItem(cacheKey(local));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Weather;
    if (!parsed || typeof parsed.tempMax !== 'number') return null;
    if (!freshWeather(parsed, new Date(now))) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function saveWeather(weather: Weather, local: boolean): Promise<void> {
  try {
    await AsyncStorage.setItem(cacheKey(local), JSON.stringify(weather));
  } catch {
    // 存不下就算了：天气是锦上添花，不该因为它失败而报错
  }
}

interface OpenMeteoResponse {
  current?: {
    temperature_2m?: number;
    relative_humidity_2m?: number;
    weather_code?: number;
    wind_speed_10m?: number;
  };
  daily?: {
    weather_code?: number[];
    temperature_2m_max?: number[];
    temperature_2m_min?: number[];
  };
  hourly?: { time?: string[]; temperature_2m?: number[] };
}

/**
 * 拉今天的天气。
 *
 * 超时给 8 秒：宿舍网差时宁可继续用缓存，也别让界面卡在「加载中」。
 */
export async function fetchWeather(
  coords: { lat: number; lon: number },
  now = new Date()
): Promise<Weather> {
  const url =
    'https://api.open-meteo.com/v1/forecast' +
    `?latitude=${coords.lat.toFixed(3)}&longitude=${coords.lon.toFixed(3)}` +
    '&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m' +
    '&daily=weather_code,temperature_2m_max,temperature_2m_min' +
    '&hourly=temperature_2m&timezone=auto&forecast_days=1';

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`天气接口 ${response.status}`);
    const payload = (await response.json()) as OpenMeteoResponse;
    if (!Number.isFinite(payload.daily?.temperature_2m_min?.[0]) ||
        !Number.isFinite(payload.daily?.temperature_2m_max?.[0])) throw new Error('天气数据不完整');
    const times = payload.hourly?.time ?? [];
    const temps = payload.hourly?.temperature_2m ?? [];
    const hours: HourPoint[] = times
      .map((time, index) => ({ hour: Number(time.slice(11, 13)), temp: temps[index] }))
      .filter((point) => Number.isFinite(point.hour) && Number.isFinite(point.temp))
      .map((point) => ({ hour: point.hour, temp: Math.round(point.temp) }));

    const sample: WeatherSample = {
      code: payload.current?.weather_code ?? payload.daily?.weather_code?.[0] ?? 3,
      tempMin: payload.daily?.temperature_2m_min?.[0] ?? payload.current?.temperature_2m ?? 0,
      tempMax: payload.daily?.temperature_2m_max?.[0] ?? payload.current?.temperature_2m ?? 0,
      humidity: payload.current?.relative_humidity_2m ?? 0,
      windSpeed: payload.current?.wind_speed_10m ?? 0,
      hours,
      fetchedAt: now.getTime(),
    };
    return buildWeather(sample);
  } finally {
    clearTimeout(timer);
  }
}
