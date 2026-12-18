import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { examCountdown, sortedExams } from '../day';
import { validExam } from '../library';
import { useTheme } from '../theme';
import { Exam } from '../types';
import { Action, Panel, usePanelStyles } from './Panel';

export function ExamPanel({ exams, now, close, save, enabled, toggle, reminders }: {
  exams: Exam[]; now: Date; close: () => void; save: (list: Exam[]) => void;
  enabled: boolean; toggle: () => void; reminders: boolean;
}) {
  const ui = usePanelStyles();
  const { colors } = useTheme();
  const [item, setItem] = useState<Exam>();
  const [armed, setArmed] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const edit = (exam?: Exam) => {
    setArmed(false);
    setInvalid(false);
    setItem(exam);
  };
  const existing = exams.some((x) => x.id === item?.id);
  const field = (key: keyof Exam, label: string, hint: string, maxLength: number) => (
    <View style={{ gap: 4 }}>
      <Text style={ui.small}>{label}</Text>
      <TextInput accessibilityLabel={label} value={item?.[key]} maxLength={maxLength} placeholder={hint}
        placeholderTextColor={colors.inkFaint} style={ui.input}
        onChangeText={(v) => item && setItem({ ...item, [key]: v })} />
    </View>
  );
  return (
    <Panel title={item ? (existing ? '编辑考试' : '添加考试') : '考试模式'} close={close}>
      {item ? <>
        {field('name', '科目', '如高等数学', 48)}
        {field('date', '考试日期', 'YYYY-MM-DD', 10)}
        {field('time', '开考时间', 'HH:mm', 5)}
        {field('room', '考场', '选填，可带座位号', 60)}
        {invalid && <Text style={ui.error}>请检查科目、日期和时间，如 2027-01-06 和 09:00。</Text>}
        <Action label="保存考试" primary run={() => {
          if (!validExam(item)) { setInvalid(true); return; }
          save([...exams.filter((e) => e.id !== item.id), { ...item, name: item.name.trim(), room: item.room.trim() }]);
          edit();
        }} />
        {existing && <Action label={armed ? '再次点击删除' : '删除考试'} run={() => {
          if (!armed) { setArmed(true); return; }
          save(exams.filter((e) => e.id !== item.id));
          edit();
        }} />}
        <Action label="返回列表" run={() => edit()} />
      </> : <>
        <Action primary={enabled} label={enabled ? '考试模式已开启 · 点击关闭' : '开启考试模式'} run={toggle} />
        <Text style={ui.text}>开启后，课表顶部显示最近一场考试倒计时。{reminders ? '考前通知沿用课前提醒的提前量。' : '如需系统通知，请在设置开启课前提醒。'}</Text>
        {sortedExams(exams).map((x) => (
          <Pressable key={x.id} style={ui.card} onPress={() => edit(x)} accessibilityRole="button">
            <Text style={ui.accent}>{examCountdown(x, now)}</Text>
            <Text style={ui.strong}>{x.name}　›</Text>
            <Text style={ui.text}>{x.date}　{x.time}　{x.room}</Text>
          </Pressable>
        ))}
        <Action label="＋ 添加考试" run={() => edit({ id: String(Date.now()), date: '', name: '', time: '09:00', room: '' })} />
      </>}
    </Panel>
  );
}
