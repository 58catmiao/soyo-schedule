import { useCallback, useEffect, useRef, useState } from 'react';
import Constants from 'expo-constants';
import {
  AUTO_CHECK_INTERVAL_MS,
  apkUrlsOf,
  checkForUpdate,
  openUpdate,
  readLastCheck,
  writeLastCheck,
  type UpdateInfo,
  type UpdateSource,
  type UpdateStatus,
} from '../updater';
import { canInstallInApp, downloadApk, installApk } from '../apkUpdate';

export type InstallState = 'idle' | 'downloading' | 'installing' | 'error';

export interface InstallView {
  state: InstallState;
  /** 0–1；服务端没给长度时一直是 0，界面就只显示「下载中」 */
  ratio: number;
  received: number;
  total: number;
  message: string | null;
}

const IDLE_VIEW: InstallView = { state: 'idle', ratio: 0, received: 0, total: 0, message: null };

/**
 * 应用内更新：启动时最多每 6 小时查一次（Gitee / GitHub 两个源），
 * 设置页也能手动点。查到新版本可以在应用里下载并调起系统安装器。
 */
export function useUpdateCheck() {
  const [info, setInfo] = useState<UpdateInfo | null>(null);
  const [status, setStatus] = useState<UpdateStatus>('idle');
  /** 最近一次检查是谁答的话、对方最新版本号多少——界面拿它写「来自 Gitee / GitHub」 */
  const [checked, setChecked] = useState<{ source: UpdateSource | null; latest: string | null }>({
    source: null,
    latest: null,
  });
  const [installView, setInstallView] = useState<InstallView>(IDLE_VIEW);
  const abortRef = useRef<AbortController | null>(null);

  const check = useCallback(async (manual: boolean) => {
    const current = Constants.expoConfig?.version ?? '0.0.0';
    if (!manual) {
      const last = await readLastCheck();
      if (Date.now() - last < AUTO_CHECK_INTERVAL_MS) return;
    }
    setStatus('checking');
    try {
      const result = await checkForUpdate(current);
      await writeLastCheck(Date.now());
      setChecked({ source: result.source, latest: result.latest });
      setInfo(result.update);
      setStatus(result.update ? 'available' : 'latest');
    } catch {
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    void check(false);
  }, [check]);

  const cancelInstall = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  /** 下载并安装：没有直链（或不是安卓）就退回浏览器 */
  const install = useCallback(async () => {
    if (!info) return;
    const urls = apkUrlsOf(info);
    if (!urls.length || !canInstallInApp()) {
      await openUpdate(info);
      return;
    }
    if (abortRef.current) return; // 已经在下了

    const controller = new AbortController();
    abortRef.current = controller;
    setInstallView({ ...IDLE_VIEW, state: 'downloading' });
    try {
      const file = await downloadApk(
        urls,
        (progress) => {
          setInstallView({
            state: 'downloading',
            ratio: progress.ratio,
            received: progress.received,
            total: progress.total,
            message: null,
          });
        },
        controller.signal
      );
      setInstallView((prev) => ({ ...prev, state: 'installing', ratio: 1 }));
      const result = await installApk(file);
      if (result === 'needPermission') {
        setInstallView({
          ...IDLE_VIEW,
          state: 'error',
          message: '系统还没允许本应用安装应用。到设置里打开「允许安装未知应用」，回来再点一次。',
        });
      } else if (result === 'unsupported') {
        setInstallView({
          ...IDLE_VIEW,
          state: 'error',
          message: '这个平台不能应用内安装，请用浏览器下载。',
        });
      } else {
        setInstallView(IDLE_VIEW);
      }
    } catch (error) {
      if (controller.signal.aborted) {
        setInstallView(IDLE_VIEW);
      } else {
        setInstallView({
          ...IDLE_VIEW,
          state: 'error',
          message:
            error instanceof Error && error.message === '已取消'
              ? null
              : '下载没完成，可以重试，或改用浏览器下载。',
        });
      }
    } finally {
      abortRef.current = null;
    }
  }, [info]);

  return {
    updateInfo: info,
    updateStatus: status,
    checkUpdate: check,
    /** 最近一次检查用到的源和对方版本（没检查过都是 null） */
    updateChecked: checked,
    installView,
    install,
    cancelInstall,
  };
}
