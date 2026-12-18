import { Pressable, Text, View } from 'react-native';
import { Course, Term, Todo, WEEKDAY_LABELS } from '../types';
import { timeline } from '../day';
import { toISODate, weekdayOf } from '../schedule';
import { Action, Panel, usePanelStyles } from './Panel';

export function DayPanel({ term, todos, date, now, open, close, compare }: {
  term: Term; todos: Todo[]; date: Date; now: Date; open: (course: Course) => void;
  close: () => void; compare: () => void;
}) {
  const ui = usePanelStyles();
  const items = timeline(term, date, now);
  const iso = toISODate(date);
  const tasks = todos.filter((t) => t.date === iso && !t.done);
  return (
    <Panel title={`${date.getMonth() + 1} 月 ${date.getDate()} 日 · 周${WEEKDAY_LABELS[weekdayOf(date)]}`} close={close}>
      {!items.length && <Text style={ui.strong}>这天没有课</Text>}
      {items.map(({ course, gap, overlap, state, start, end }) => (
        <View key={course.id} style={{ gap: 10 }}>
          {gap > 0 && <Text style={ui.small}>　课间空闲 {gap} 分钟</Text>}
          {overlap && <Text style={ui.error}>与上一时段重叠</Text>}
          <Pressable accessibilityRole="button" onPress={() => open(course)}
            style={[ui.card, { borderLeftWidth: 4, borderLeftColor: course.color }]}>
            <View style={ui.row}>
              <Text style={ui.accent}>{start} – {end}</Text>
              <Text style={ui.small}>{state === 'now' ? '正在上课' : state === 'past' ? '已结束' : '第 ' + course.periodStart + '–' + course.periodEnd + ' 节'}</Text>
            </View>
            <Text style={ui.strong}>{course.name}</Text>
            <Text style={ui.text}>{[course.location || '教室未定', course.teacher].filter(Boolean).join(' · ')}</Text>
            {!!course.bring && <Text style={ui.small}>带上{course.bring}</Text>}
          </Pressable>
        </View>
      ))}
      {!!tasks.length && <Text style={ui.strong}>当天待办</Text>}
      {tasks.map((t) => <Text key={t.id} style={ui.text}>○　{t.title}</Text>)}
      <Action label="找这周的共同空闲" run={compare} />
    </Panel>
  );
}
