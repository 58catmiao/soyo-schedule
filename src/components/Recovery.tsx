import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { loadRecovery, saveData } from '../storage';
import { AppData } from '../types';
import { DEFAULT_PREFS, savePrefs } from '../reminderPrefs';
import { pickFile } from '../transfer';
import { readLibrary } from '../library';
import { Action, usePanelStyles } from './Panel';

export function Recovery({ retry, prefsFailed }: { retry: () => void; prefsFailed: boolean }) {
  const ui = usePanelStyles();
  const [backup, setBackup] = useState<AppData | null>(null);
  const [selected, setSelected] = useState<AppData | null>(null);
  const [busy, setBusy] = useState(false);
  const [reset, setReset] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!prefsFailed) void loadRecovery().then(setBackup).catch(() => {});
  }, [prefsFailed]);

  async function restore() {
    setBusy(true);
    try {
      if (prefsFailed) await savePrefs(DEFAULT_PREFS);
      else if (!selected || !await saveData(selected)) throw new Error();
      retry();
    } catch {
      setError('恢复失败，请检查可用存储空间。');
    } finally {
      setBusy(false);
    }
  }

  async function choose() {
    setBusy(true);
    try {
      const raw = await pickFile();
      if (raw !== null) setSelected(readLibrary(raw));
      setError('');
    } catch {
      setError('请使用有效的 soyo 换机文件。');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ padding: 28, gap: 14, maxWidth: 480 }}>
      <Text style={ui.strong}>{prefsFailed ? '无法读取提醒偏好' : '无法读取本地课表'}</Text>
      <Text style={ui.text}>已暂停自动写入，原存档和系统提醒保持不变。请先尝试重新读取。</Text>
      <Action label="重新读取" run={retry} disabled={busy} />
      {selected || reset ? <>
        <Text style={ui.text}>{selected
          ? `恢复 ${selected.semester.name}（${selected.courses.length} 门课程，${selected.todos?.length ?? 0} 条待办）会覆盖当前课表、考试、历史和待办。`
          : '将关闭提醒及所在地天气，课表和待办保留。'}</Text>
        <Action label={reset ? '确认重置偏好' : '确认覆盖并恢复'} primary disabled={busy} run={() => void restore()} />
        <Action label="取消" disabled={busy} run={() => { setSelected(null); setReset(false); }} />
      </> : prefsFailed ? <Action label="重置提醒偏好" run={() => setReset(true)} /> : <>
        {backup && <Action label="查看本机恢复副本" disabled={busy} run={() => setSelected(backup)} />}
        <Action label="从换机文件恢复" disabled={busy} run={() => void choose()} />
      </>}
      {!!error && <Text style={ui.error}>{error}</Text>}
    </View>
  );
}
