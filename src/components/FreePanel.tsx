import { useState } from 'react';
import { Platform, Share, Text, TextInput, View } from 'react-native';
import { Term, WEEKDAYS, WEEKDAY_LABELS } from '../types';
import { busyCode, commonFree } from '../availability';
import { useTheme } from '../theme';
import { datesOfWeek, formatRange } from '../schedule';
import { Action, Panel, usePanelStyles } from './Panel';

export function FreePanel({ term, week, close }: { term: Term; week: number; close: () => void }) {
  const ui = usePanelStyles();
  const { colors } = useTheme();
  const [input, setInput] = useState('');
  const [note, setNote] = useState('');
  const code = busyCode(term, week);
  let free: string[][] = [];
  let error = '';
  try {
    free = commonFree(term, week, input);
  } catch (e) {
    error = (e as Error).message;
  }
  async function share() {
    try {
      if (Platform.OS === 'web') {
        await navigator.clipboard.writeText(code);
        setNote('已复制忙闲码');
      } else await Share.share({ message: code });
    } catch {
      setNote('可长按上方忙闲码复制');
    }
  }
  return (
    <Panel title="一起找空闲" close={close}>
      <Text style={ui.strong}>第 {week} 周 · {formatRange(datesOfWeek(week, term.semester))}</Text>
      <Text style={ui.small}>适合同作息的同学。只分享这一周的日期、节次数和有课时段，不含课程名、教室、待办或考试。请留意其他安排。</Text>
      <View style={ui.card}><Text selectable style={ui.text}>{code}</Text></View>
      <Action primary label={Platform.OS === 'web' ? '复制我的忙闲码' : '分享我的忙闲码'} run={() => void share()} />
      {!!note && <Text style={ui.small}>{note}</Text>}
      <TextInput multiline value={input} style={ui.input} autoCapitalize="none" autoCorrect={false}
        onChangeText={setInput} placeholderTextColor={colors.inkFaint} maxLength={4000}
        placeholder="粘贴同学的忙闲码，每人一行" />
      {!!error && <Text style={ui.error}>{error}</Text>}
      {!error && <Text style={ui.strong}>{input.trim() ? '共同空闲' : '我的空闲'} · 节次</Text>}
      {free.map((slots, i) => (
        <View key={i} style={ui.row}>
          <Text style={ui.accent}>周{WEEKDAY_LABELS[WEEKDAYS[i]]}</Text>
          <Text style={[ui.text, { flex: 1 }]}>{slots.join('、') || '已满'}</Text>
        </View>
      ))}
    </Panel>
  );
}
