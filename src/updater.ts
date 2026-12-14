import AsyncStorage from '@react-native-async-storage/async-storage';
import { Linking } from 'react-native';

/**
 * 应用内更新：同时问 Gitee 和 GitHub 的「最新 release」，取版本最高的那个。
 *
 * 为什么要两个源：GitHub 的 API 和下载地址在国内都不稳（动不动超时、拉大包容易断流），
 * Gitee 在国内快，但附件有 100MB 上限、还可能限速，两边发布也未必同步。
 * 所以两个都问：谁版本新用谁；版本相同时优先用 Gitee 的下载地址（快），
 * Gitee 没仓库 / 没发版 / 连不上时自动落回 GitHub，一个源挂了不影响检查更新。
 */

export const REPO = '58catmiao/soyo-schedule';
/** Gitee 上的镜像仓库，约定与 GitHub 同名；没建之前这里会 404，自动落回 GitHub */
export const GITEE_REPO = 'catmiao58/soyo-schedule';

export const RELEASES_PAGE = `https://github.com/${REPO}/releases`;
export const GITEE_RELEASES_PAGE = `https://gitee.com/${GITEE_REPO}/releases`;

const GITHUB_API = `https://api.github.com/repos/${REPO}/releases/latest`;
const GITEE_API = `https://gitee.com/api/v5/repos/${GITEE_REPO}/releases/latest`;
const LAST_CHECK_KEY = 'soyo.updateCheckedAt';
/** 自动检查的间隔：6 小时。手动点「检查更新」不受它限制。 */
export const AUTO_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
/** 单个源最多等这么久；两个源是并行的，所以整体也就这么长 */
const REQUEST_TIMEOUT_MS = 8000;

export type UpdateSource = 'gitee' | 'github';

export interface UpdateInfo {
  version: string;
  notes: string;
  /** 首选下载地址（版本最新那个源给的 APK） */
  apkUrl: string | null;
  /** 首选地址失效时的备用 APK 地址（另一个源） */
  apkMirrors: string[];
  pageUrl: string;
  /** 这个版本信息是从哪个源拿到的 */
  source: UpdateSource;
}

export type UpdateStatus = 'idle' | 'checking' | 'latest' | 'available' | 'error';

/** "v1.9.1" / "1.9.1" → [1, 9, 1] */
export function versionParts(version: string): number[] {
  return version
    .replace(/^v/i, '')
    .split('.')
    .map((part) => Number.parseInt(part, 10) || 0);
}

/** 大于返回 1，相等返回 0，小于返回 -1 */
export function compareVersions(a: string, b: string): number {
  const left = versionParts(a);
  const right = versionParts(b);
  const length = Math.max(left.length, right.length);
  for (let i = 0; i < length; i += 1) {
    const diff = (left[i] ?? 0) - (right[i] ?? 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}

function shorten(text: string, max = 400): string {
  const flat = text.replace(/\r/g, '').trim();
  return flat.length > max ? `${flat.slice(0, max)}…` : flat;
}

/** 一个源解析出来的 release；apkUrl 为空表示这个源的 release 没挂 APK */
interface RawRelease {
  version: string;
  notes: string;
  apkUrl: string | null;
  pageUrl: string;
}

interface RawReleaseJson {
  tag_name?: string;
  name?: string;
  body?: string;
  description?: string;
  html_url?: string;
  assets?: { name?: string; browser_download_url?: string }[];
}

/**
 * 取一个源的 latest release。
 * 返回 null 表示「这个源答话了，但没有发过 release」；抛错表示「这个源连不上」。
 */
async function fetchJson(url: string, headers: Record<string, string>): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, { headers, signal: controller.signal });
    if (response.status === 404) return null; // 没发过 release，或者仓库根本不存在
    if (!response.ok) throw new Error(`${url} → ${response.status}`);
    return (await response.json()) as unknown;
  } finally {
    clearTimeout(timer);
  }
}

function parseRelease(data: unknown, fallbackPage: string): RawRelease | null {
  const raw = (data ?? {}) as RawReleaseJson;
  const version = (raw.tag_name ?? '').replace(/^v/i, '').trim();
  if (!version) return null;
  const assets = Array.isArray(raw.assets) ? raw.assets : [];
  const apk = assets.find((asset) => (asset.name ?? '').toLowerCase().endsWith('.apk'));
  return {
    version,
    notes: shorten(raw.body ?? raw.description ?? ''),
    apkUrl: apk?.browser_download_url ?? null,
    pageUrl: raw.html_url ?? fallbackPage,
  };
}

async function fetchGiteeRelease(): Promise<RawRelease | null> {
  const data = await fetchJson(GITEE_API, {
    Accept: 'application/json',
    'User-Agent': 'soyo-schedule',
  });
  return data ? parseRelease(data, GITEE_RELEASES_PAGE) : null;
}

async function fetchGithubRelease(): Promise<RawRelease | null> {
  const data = await fetchJson(GITHUB_API, {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'soyo-schedule',
  });
  return data ? parseRelease(data, RELEASES_PAGE) : null;
}

/**
 * 一次检查的结果。
 * 即使没有新版本也把「谁答的话」「对方最新版本是多少」带回来，
 * 界面上才能写清「已是最新（来自 Gitee）」——不然用户没法判断是不是还在走 GitHub。
 */
export interface CheckResult {
  update: UpdateInfo | null;
  /** 这次是从哪个源拿到最新版本号的 */
  source: UpdateSource | null;
  /** 对方给的最新版本号（可能不比当前新） */
  latest: string | null;
}

/**
 * 查最新版本：两个源并行问，取版本最高的。
 * 两个源都连不上才抛错（交给调用方显示人话）；
 * 都答话了但没有比当前新的，update 为 null。
 */
export async function checkForUpdate(currentVersion: string): Promise<CheckResult> {
  const settled = await Promise.allSettled([fetchGiteeRelease(), fetchGithubRelease()]);
  const found: { release: RawRelease; source: UpdateSource }[] = [];
  settled.forEach((result, index) => {
    if (result.status === 'fulfilled' && result.value) {
      found.push({ release: result.value, source: index === 0 ? 'gitee' : 'github' });
    }
  });

  if (found.length === 0) {
    // 404 也被 fetchJson 当成 null（「这个源没发过 release」）。两个源都拿不到版本号时
    // 不能当「已是最新」——那会让 404 + 超时 显示成已是最新，还把 6 小时自动检查挡掉。
    throw new Error('两个更新源都没有给出可用的版本信息');
  }

  // 版本高的在前；版本一样时 Gitee 在前（国内下载快）
  found.sort((a, b) => {
    const byVersion = compareVersions(b.release.version, a.release.version);
    if (byVersion !== 0) return byVersion;
    return a.source === 'gitee' ? -1 : 1;
  });

  const best = found[0];
  const headline = { source: best.source, latest: best.release.version };
  if (compareVersions(best.release.version, currentVersion) <= 0) {
    return { update: null, ...headline };
  }

  const mirrors = found
    .slice(1)
    // 只拿版本跟最高版相同的备用下载地址；别的版本（可能更旧）不能当兜底给安装器
    .filter((item) => compareVersions(item.release.version, best.release.version) === 0)
    .map((item) => item.release.apkUrl)
    .filter((url): url is string => Boolean(url) && url !== best.release.apkUrl);

  return {
    ...headline,
    update: {
      version: best.release.version,
      notes: best.release.notes,
      apkUrl: best.release.apkUrl,
      apkMirrors: mirrors,
      pageUrl: best.release.pageUrl,
      source: best.source,
    },
  };
}

export async function readLastCheck(): Promise<number> {
  try {
    const raw = await AsyncStorage.getItem(LAST_CHECK_KEY);
    const value = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(value) ? value : 0;
  } catch {
    return 0;
  }
}

export async function writeLastCheck(at: number): Promise<void> {
  try {
    await AsyncStorage.setItem(LAST_CHECK_KEY, String(at));
  } catch {
    // 记不下来就下次再查，不影响使用
  }
}

/** 打开下载地址；没挂 APK 就退到 release 页面 */
export async function openUpdate(info: UpdateInfo): Promise<boolean> {
  const url = info.apkUrl ?? info.pageUrl;
  try {
    await Linking.openURL(url);
    return true;
  } catch {
    return false;
  }
}

/** 首选地址和备用地址排成一列，应用内下载按顺序重试 */
export function apkUrlsOf(info: UpdateInfo): string[] {
  return [info.apkUrl, ...info.apkMirrors].filter((url): url is string => Boolean(url));
}
