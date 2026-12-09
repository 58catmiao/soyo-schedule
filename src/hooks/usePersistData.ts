import { useCallback, useEffect, useRef, useState } from 'react';
import { AppData } from '../types';
import { saveData } from '../storage';

/**
 * 本地落盘。
 *
 * 只有用户真的动过课表（markDirty）才写：首启的示例数据不该被写死进本地。
 * 写失败也不静默：结果翻到 saveFailed 上，界面留一条可见提示和一次重试。
 */
export function usePersistData(data: AppData | null) {
  const dirtyRef = useRef(false);
  const [saveFailed, setSaveFailed] = useState(false);

  const markDirty = useCallback(() => {
    dirtyRef.current = true;
  }, []);

  useEffect(() => {
    if (!dirtyRef.current || !data) return undefined;
    dirtyRef.current = false;
    let cancelled = false;
    void saveData(data).then((ok) => {
      if (!cancelled) setSaveFailed(!ok);
    });
    return () => {
      cancelled = true;
    };
  }, [data]);

  const retry = useCallback(() => {
    if (!data) return;
    void saveData(data).then((ok) => setSaveFailed(!ok));
  }, [data]);

  return { markDirty, saveFailed, retry };
}
