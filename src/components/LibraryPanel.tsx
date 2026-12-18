import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { AppData, Term } from '../types';
import { changes, exportLibrary, importLibrary, readLibrary, switchTerm, validDate } from '../library';
import { parseISODate, toISODate } from '../schedule';
import { exportFile, pickFile } from '../transfer';
import { Action, Panel, usePanelStyles } from './Panel';
import { useTheme } from '../theme';

export function Diff({ before, after }: { before: Term; after: Term }) {
  const ui = usePanelStyles();
  const newTerm = before.semester.startDate !== after.semester.startDate;
  const rows = changes(newTerm ? { ...before, courses: [] } : before, after);
  const hasOld = !!before.courses.length || !!before.exams?.length;
  return (
    <>
      <View style={ui.card}>
        <Text style={ui.strong}>{after.semester.name} · {after.courses.length} 门</Text>
        <Text style={ui.text}>{after.semester.startDate} 开始 · 共 {after.semester.totalWeeks} 周</Text>
        <Text style={ui.small}>{hasOld && (newTerm ? '原课表会保留在学期历史中。' : '当前课表会保留为上一版。')}待办保留。</Text>
      </View>
      {newTerm ? <Text style={ui.strong}>{rows.length ? '目标学期课程' : '新学期还没有课程'}</Text>
        : rows.length ? <Text style={ui.strong}>课程变化 · {rows.length} 项</Text>
        : <Text style={ui.small}>上课安排没有变化</Text>}
      {rows.map((change, i) => (
        <View key={i} style={ui.row}>
          {!newTerm && <Text style={ui.accent}>{change.kind}</Text>}
          <Text style={[ui.text, { flex: 1 }]}>{change.text}</Text>
        </View>
      ))}
    </>
  );
}

export function LibraryPanel({ data, close, apply }: {
  data: AppData; close: () => void; apply: (next: AppData) => void;
}) {
  const ui = usePanelStyles();
  const { colors } = useTheme();
  const [preview, setPreview] = useState<{ title: string; next: AppData; detail?: string }>();
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [date, setDate] = useState('');
  const [busy, setBusy] = useState(false);
  const select = (term: Term, title: string) => {
    setError('');
    setPreview({ title, next: switchTerm(data, term) });
  };
  const transfer = async (writing: boolean) => {
    setBusy(true);
    setError('');
    try {
      if (writing) {
        await exportFile('soyo-' + toISODate(new Date()) + '.json', exportLibrary(data));
      } else {
        const raw = await pickFile();
        if (raw === null) return;
        const file = readLibrary(raw);
        const next = importLibrary(data, file);
        setPreview({ title: '确认导入文件', next,
          detail: `文件含 ${1 + (file.history?.length ?? 0)} 个学期、${file.todos?.length ?? 0} 条待办。当前课程和考试将由文件替换，历史按开学日合并，重复的历史与待办保留本机版本。` });
      }
    } catch {
      setError(writing ? '未能导出，请检查存储与分享权限。' : '未能读取，请选择有效的 soyo 换机文件（最多 1.5 MB）。原课表没有变化。');
    } finally {
      setBusy(false);
    }
  };
  const create = () => {
    if (!name.trim() || !validDate(date) || parseISODate(date).getDay() !== 1) {
      setError('请输入学期名称和有效的第一周周一日期。');
      return;
    }
    if ([data, ...(data.history ?? [])].some((t) => t.semester.startDate === date)) {
      setError('这个日期已有学期，请直接切换。');
      return;
    }
    select({ semester: { ...data.semester, name: name.trim(), startDate: date }, courses: [] }, '确认新建学期');
  };
  const entry = (term: Term, title: string) => (
    <Pressable key={term.semester.startDate} onPress={() => select(term, title)}
      accessibilityRole="button" style={ui.card}>
      <Text style={ui.strong}>{term.semester.name} · {term.courses.length} 门　›</Text>
      <Text style={ui.small}>{term.semester.startDate} 开始 · {term.semester.totalWeeks} 周 · {term.exams?.length ?? 0} 场考试</Text>
    </Pressable>
  );
  return (
    <Panel title={preview?.title ?? '课表备份与学期'} close={close}>
      {preview ? <>
        {preview.detail && <Text style={ui.text}>{preview.detail}</Text>}
        <Diff before={data} after={preview.next} />
        <Action label={preview.title} primary run={() => apply(preview.next)} />
        <Action label="返回" run={() => setPreview(undefined)} />
      </> : <>
        <Text style={ui.strong}>上一个版本</Text>
        {data.previous ? entry(data.previous, '恢复上一版') : <Text style={ui.small}>导入或清空课程时，原课表会自动保留在这里或存入学期历史。</Text>}
        <Text style={ui.strong}>学期历史</Text>
        <Text style={ui.small}>当前 · {data.semester.name}　{data.semester.startDate} 开始</Text>
        {data.history?.map((term) => entry(term, '切换学期'))}
        {creating ? <>
          <TextInput style={ui.input} placeholderTextColor={colors.inkFaint} placeholder="学期名称" maxLength={40} value={name} onChangeText={setName} />
          <TextInput style={ui.input} placeholderTextColor={colors.inkFaint} placeholder="第一周周一，如 2027-03-01" maxLength={10} value={date} onChangeText={setDate} />
          <Action label="预览新学期" run={create} />
        </> : <Action label="＋ 新建空白学期" run={() => setCreating(true)} />}
        <Text style={ui.strong}>换机文件</Text>
        <Text style={ui.small}>明文包含当前与历史课表、考试和待办。请仅保存到可信位置。提醒偏好、定位和登录信息不会导出。</Text>
        <View style={ui.row}>
          <View style={{ flex: 1 }}><Action label="导出文件" run={() => void transfer(true)} disabled={busy} /></View>
          <View style={{ flex: 1 }}><Action label="选择文件" run={() => void transfer(false)} disabled={busy} /></View>
        </View>
        {!!error && <Text style={ui.error}>{error}</Text>}
      </>}
    </Panel>
  );
}
