import Constants from 'expo-constants';
import { Platform } from 'react-native';
import type { File } from 'expo-file-system';

/**
 * 应用内下载 + 调起系统安装器。
 *
 * 以前只把下载地址丢给浏览器：GitHub 一慢就卡在浏览器里，用户也不知道下到哪了。
 * 现在下到应用缓存目录（有进度、能取消、首选地址失败自动换备用地址），
 * 再用 content:// + 安装意图交给系统装。
 *
 * 两个坑记在这：
 * 1. expo-file-system / expo-intent-launcher 没有网页实现，**静态 import 会让网页版整个白屏**，
 *    所以这三个模块一律在函数里动态 import，网页端永远不会真正加载它们。
 * 2. 安卓 8 起「安装未知应用」是每个应用单独的开关，没开时安装意图会失败——
 *    这时把用户送到系统设置那一页，回来再点一次即可。
 */

const APK_MIME = 'application/vnd.android.package-archive';
const ANDROID = Platform.OS === 'android';
/** FLAG_GRANT_READ_URI_PERMISSION：把 content:// 的读权限临时授给安装器 */
const FLAG_GRANT_READ_URI = 1;

type FsModule = typeof import('expo-file-system');
type LegacyModule = typeof import('expo-file-system/legacy');
type IntentModule = typeof import('expo-intent-launcher');

let cached: { fs: FsModule; legacy: LegacyModule; intent: IntentModule } | null = null;

/** 只在安卓上、并且第一次真要用的时候才加载原生模块 */
async function nativeModules() {
  if (!ANDROID) throw new Error('这个平台不支持应用内安装');
  if (!cached) {
    const [fs, legacy, intent] = await Promise.all([
      import('expo-file-system'),
      import('expo-file-system/legacy'),
      import('expo-intent-launcher'),
    ]);
    cached = { fs, legacy, intent };
  }
  return cached;
}

export type InstallResult = 'started' | 'needPermission' | 'unsupported';

export interface DownloadProgressInfo {
  /** 已下载字节 */
  received: number;
  /** 总字节；服务端没给 Content-Length 时是 -1 */
  total: number;
  /** 0–1；拿不到总长度时给 0 */
  ratio: number;
}

/** 只有安卓能做应用内安装；网页 / iOS 走浏览器 */
export function canInstallInApp(): boolean {
  return ANDROID;
}

function packageName(): string {
  return Constants.expoConfig?.android?.package ?? 'com.soyo.timetable';
}

/**
 * 按顺序尝试每个地址，第一个成功的留下。
 * signal 用来取消（取消后不再换地址重试）。
 */
export async function downloadApk(
  urls: string[],
  onProgress: (info: DownloadProgressInfo) => void,
  signal?: AbortSignal
): Promise<File> {
  if (!urls.length) throw new Error('没有可用的下载地址');
  const { fs } = await nativeModules();
  const { Directory, File: FsFile, Paths } = fs;

  const dir = new Directory(Paths.cache, 'soyo-updates');
  if (!dir.exists) dir.create({ idempotent: true, intermediates: true });
  // 清掉上次下载的包，别让缓存目录越堆越多
  try {
    for (const entry of dir.list()) {
      if (entry instanceof FsFile) entry.delete();
    }
  } catch {
    // 清不掉就算了，接着下载
  }

  let lastError: unknown = null;
  for (const url of urls) {
    if (signal?.aborted) throw new Error('已取消');
    const target = new FsFile(dir, `soyo-${Date.now()}.apk`);
    try {
      return await FsFile.downloadFileAsync(url, target, {
        idempotent: true,
        signal,
        onProgress: (data) => {
          const total = typeof data.totalBytes === 'number' ? data.totalBytes : -1;
          onProgress({
            received: data.bytesWritten,
            total,
            ratio: total > 0 ? Math.min(1, data.bytesWritten / total) : 0,
          });
        },
      });
    } catch (error) {
      if (signal?.aborted) throw new Error('已取消');
      lastError = error;
      try {
        if (target.exists) target.delete();
      } catch {
        // 删不掉不影响换地址重试
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error('下载失败');
}

/** 把下载好的 APK 交给系统安装器；没给「安装未知应用」权限时把用户送去设置页 */
export async function installApk(file: File): Promise<InstallResult> {
  if (!ANDROID) return 'unsupported';
  const { legacy, intent } = await nativeModules();
  const contentUri = await legacy.getContentUriAsync(file.uri);
  try {
    await intent.startActivityAsync('android.intent.action.VIEW', {
      data: contentUri,
      type: APK_MIME,
      flags: FLAG_GRANT_READ_URI,
    });
    return 'started';
  } catch {
    try {
      await intent.startActivityAsync('android.settings.MANAGE_UNKNOWN_APP_SOURCES', {
        data: `package:${packageName()}`,
      });
    } catch {
      // 有些 ROM 没有这一页，那就只能让用户自己去设置里找
    }
    return 'needPermission';
  }
}
