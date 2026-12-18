import AsyncStorage from '@react-native-async-storage/async-storage';
import { parseData } from './library';
import { AppData } from './types';

const KEY = 'soyo.data.v1';
const RECOVERY = 'soyo.data.recovery.v1';

export async function loadRecovery() {
  const raw = await AsyncStorage.getItem(RECOVERY);
  return raw === null ? null : parseData(raw);
}

/** 只有键不存在才是首次安装。I/O 错误和损坏数据由启动页拦截。 */
export async function loadData(): Promise<AppData | null> {
  const raw = await AsyncStorage.getItem(KEY);
  if (raw !== null) return parseData(raw);
  if (await loadRecovery()) throw new Error('主存档缺失，仍有恢复副本');
  return null;
}

let writes = Promise.resolve(true);

/**
 * 落盘。失败返回 false，不再静默吞掉：
 * 写不进去时界面上必须能看见，否则用户改了课表、下次打开发现回退了，
 * 只会以为 App 在吃数据。调用方负责把 false 变成一条可见提示。
 */
export async function saveData(data: AppData): Promise<boolean> {
  writes = writes.then(async () => {
    const json = JSON.stringify(data);
    parseData(json);
    await AsyncStorage.setItem(KEY, json);
    // 单独保留已校验的副本，主键损坏时须在启动页明确选择恢复。
    await AsyncStorage.setItem(RECOVERY, json).catch(() => {});
    return true;
  }).catch(() => false);
  return writes;
}
