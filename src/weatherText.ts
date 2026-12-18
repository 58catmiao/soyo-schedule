/**
 * 天气的「话」和「插画归属」——纯函数，不碰网络也不碰存储。
 *
 * 放在单独一个文件里是为了能被 `scripts/verify-weather.js` 直接跑到：
 * 取数和缓存那一半要用 AsyncStorage（原生模块），node 里没法加载。
 */

import { emWidth } from './courseText';

export type WeatherKind = 'sun' | 'cloud' | 'rain' | 'snow' | 'fog' | 'storm';

export interface HourPoint {
  /** 几点（0–23） */
  hour: number;
  temp: number;
}

export interface Weather {
  kind: WeatherKind;
  /** 天气码对应的中文：「小雨」「晴」 */
  text: string;
  tempMin: number;
  tempMax: number;
  humidity: number;
  /** km/h */
  windSpeed: number;
  hours: HourPoint[];
  /** 取数时刻，用来判断缓存新不新 */
  fetchedAt: number;
}

export interface WeatherSample {
  code: number;
  tempMin: number;
  tempMax: number;
  humidity: number;
  windSpeed: number;
  hours: HourPoint[];
  fetchedAt: number;
}

/** WMO 天气码 → 中文 + 该用哪张插画 */
const CODES: { test: (code: number) => boolean; text: string; kind: WeatherKind }[] = [
  { test: (c) => c === 0, text: '晴', kind: 'sun' },
  { test: (c) => c === 1, text: '晴间多云', kind: 'sun' },
  { test: (c) => c === 2, text: '多云', kind: 'cloud' },
  { test: (c) => c === 3, text: '阴', kind: 'cloud' },
  { test: (c) => c === 45 || c === 48, text: '有雾', kind: 'fog' },
  { test: (c) => c >= 51 && c <= 57, text: '小雨', kind: 'rain' },
  { test: (c) => c === 61 || c === 80, text: '小雨', kind: 'rain' },
  { test: (c) => c === 63 || c === 81, text: '中雨', kind: 'rain' },
  { test: (c) => c === 65 || c === 82, text: '大雨', kind: 'rain' },
  { test: (c) => c === 66 || c === 67, text: '冻雨', kind: 'rain' },
  { test: (c) => c === 71 || c === 77 || c === 85, text: '小雪', kind: 'snow' },
  { test: (c) => c === 73, text: '中雪', kind: 'snow' },
  { test: (c) => c === 75 || c === 86, text: '大雪', kind: 'snow' },
  { test: (c) => c === 95 || c === 96 || c === 99, text: '雷阵雨', kind: 'storm' },
];

/** 认不出的天气码按多云处理：宁可少说一句，也别画成晴天 */
export function describeCode(code: number): { text: string; kind: WeatherKind } {
  const hit = CODES.find((entry) => entry.test(code));
  return hit ? { text: hit.text, kind: hit.kind } : { text: '多云', kind: 'cloud' };
}

/** 接口拿到的原始数字（小数、缺项）在这里收成卡上要显示的样子 */
export function buildWeather(sample: WeatherSample): Weather {
  const { text, kind } = describeCode(sample.code);
  return {
    kind,
    text,
    tempMin: Math.round(sample.tempMin),
    tempMax: Math.round(sample.tempMax),
    humidity: Math.round(sample.humidity),
    windSpeed: Math.round(sample.windSpeed),
    hours: sample.hours,
    fetchedAt: sample.fetchedAt,
  };
}

/** 卡片第一行：「4–11℃ · 小雨」 */
export function headlineOf(w: Weather): string {
  return `${w.tempMin}–${w.tempMax}℃ · ${w.text}`;
}

/** 一句建议，最多两条：出门前扫一眼就知道要不要带伞、要不要加衣服 */
export function tipsOf(w: Weather): string[] {
  const tips: string[] = [];
  if (w.kind === 'rain' || w.kind === 'storm') tips.push('带伞');
  if (w.kind === 'snow') tips.push('路滑慢走');
  if (w.tempMin <= 8) tips.push('加件外套');
  if (w.kind === 'sun' && w.tempMax >= 28) tips.push('防晒');
  if (w.windSpeed >= 25) tips.push('风大');
  return tips.slice(0, 2);
}

/** 展开后最下面那行：湿度、风、今天的高低温 */
export function detailOf(w: Weather): string {
  const wind = w.windSpeed >= 30 ? '风大' : w.windSpeed >= 12 ? '有风' : '风小';
  return `湿度 ${w.humidity}% · ${wind} ${w.windSpeed}km/h · 今天最高 ${w.tempMax}°，夜里降到 ${w.tempMin}°`;
}

/** 天气 emoji：系统通知里放不了插画，一个符号就能说清下不下雨 */
export function emojiOf(kind: WeatherKind): string {
  switch (kind) {
    case 'sun':
      return '☀️';
    case 'snow':
      return '❄️';
    case 'fog':
      return '🌫️';
    case 'storm':
      return '⛈️';
    case 'rain':
      return '🌧️';
    case 'cloud':
    default:
      return '☁️';
  }
}

/** 通知正文的宽度预算（汉字宽为单位）：横幅只有一行，超了就被省略号吃掉 */
export const NOTIFY_BODY_BUDGET = 13;

/** 建议压成两个字：横幅上多一个字就是多一份被截的风险 */
const SHORT_TIPS: Record<string, string> = {
  带伞: '带伞',
  路滑慢走: '路滑',
  加件外套: '加衣',
  防晒: '防晒',
  风大: '风大',
};

/**
 * 合并进通知正文的那一句：「🌧️ 4–11℃ 小雨·带伞」。
 *
 * 通知横幅只有一行正文，字号还是系统定的（App 改不了），字一多就被省略号吃掉。
 * 所以这里不放整句话：温度 + 天气 + 一个两字建议，逗号也压成间隔点，
 * 剩下的解释留给 App 里的天气卡。放不下建议就只留温度那半截。
 */
export function reminderLine(w: Weather | null): string {
  if (!w) return '';
  const core = `${emojiOf(w.kind)} ${w.tempMin}–${w.tempMax}℃ ${w.text}`;
  const tip = tipsOf(w)[0];
  const short = tip ? SHORT_TIPS[tip] ?? tip : '';
  return short && emWidth(`${core}·${short}`) <= NOTIFY_BODY_BUDGET ? `${core}·${short}` : core;
}

/**
 * 展开卡那一排小格子：从现在起每 3 小时挑一个点。
 * 跨天时拿最后几个点顶上，宁可温度重复，也别让那一排空掉。
 */
export function pickHourPoints(hours: HourPoint[], now: Date): HourPoint[] {
  if (hours.length === 0) return [];
  const current = now.getHours();
  const picked: HourPoint[] = [];
  for (const offset of [1, 4, 7, 10]) {
    const target = (current + offset) % 24;
    const hit = hours.find((h) => h.hour === target) ?? hours[Math.min(hours.length - 1, offset * 2)];
    if (hit) picked.push(hit);
  }
  return picked;
}

/** 三小时内的缓存算新鲜：天气不会三小时就变一次 */
export function freshWeather(w: Weather | null, now: Date): w is Weather {
  return !!w && now.getTime() >= w.fetchedAt && now.getTime() - w.fetchedAt < WEATHER_TTL_MS
    && new Date(w.fetchedAt).toDateString() === now.toDateString();
}

export const WEATHER_TTL_MS = 3 * 60 * 60 * 1000;
