import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Todo } from '../types';
import { describeDate } from '../todos';
import { radius, type as t, themedStyles } from '../theme';
import { safeTop } from '../safeArea';
import type { Campus } from '../campus';
import { CampusScene } from '../components/CampusScene';

interface Props {
  campus: Campus;
  todos: Todo[];
  today: string;
  onCreate: () => void;
  onOpenTodo: (todo: Todo) => void;
  onToggleTodo: (id: string) => void;
  /**
   * 清掉全部「已完成」。撤销在主控那边做，这里只负责「点两下才算数」，
   * 不传就不显示入口（老调用方不受影响）。
   */
  onClearDone?: () => void;
}

function byDate(a: Todo, b: Todo): number {
  return a.date.localeCompare(b.date) || a.id.localeCompare(b.id);
}

function TodoRow({
  todo,
  today,
  onOpen,
  onToggle,
}: {
  todo: Todo;
  today: string;
  onOpen: () => void;
  onToggle: () => void;
}) {
  const styles = useStyles();
  const overdue = !todo.done && todo.date < today;
  const when = describeDate(todo.date, today);
  const meta = overdue ? `逾期 · ${when}` : todo.note ? `${when} · ${todo.note}` : when;

  return (
    <View style={styles.row}>
      <Pressable
        onPress={onToggle}
        hitSlop={4}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: todo.done }}
        accessibilityLabel={`${todo.title}，${todo.done ? '已完成' : '未完成'}`}
        style={styles.checkHit}
      >
        <View style={[styles.checkbox, todo.done && styles.checkboxOn]}>
          {todo.done ? <Text style={styles.checkboxMark}>✓</Text> : null}
        </View>
      </Pressable>
      <Pressable onPress={onOpen} style={({ pressed }) => [styles.rowMain, pressed && styles.pressed]}>
        <Text numberOfLines={2} style={[styles.rowName, todo.done && styles.done]}>
          {todo.title}
        </Text>
        <Text numberOfLines={1} style={[styles.rowMeta, overdue && styles.overdue]}>
          {meta}
        </Text>
      </Pressable>
    </View>
  );
}

/**
 * 待办总览。
 *
 * 今日页只露今天和逾期的那几条，做完了、排到下周的都要有地方翻——
 * 这一页按「逾期 / 今天 / 后续 / 已完成」四段把所有待办摊开，新建也从这里进。
 */
export function TodosScreen({
  campus,
  todos,
  today,
  onCreate,
  onOpenTodo,
  onToggleTodo,
  onClearDone,
}: Props) {
  const styles = useStyles();
  const topPad = safeTop();
  /** 清理已完成要点两次：第一次只上膛，几秒后自己退弹 */
  const [clearArmed, setClearArmed] = useState(false);

  useEffect(() => {
    if (!clearArmed) return undefined;
    const timer = setTimeout(() => setClearArmed(false), 4000);
    return () => clearTimeout(timer);
  }, [clearArmed]);

  const pending = todos.filter((t) => !t.done);
  const overdue = pending.filter((t) => t.date < today).sort(byDate);
  const dueToday = pending.filter((t) => t.date === today).sort(byDate);
  const later = pending.filter((t) => t.date > today).sort(byDate);
  const done = todos.filter((t) => t.done).sort((a, b) => b.date.localeCompare(a.date));

  const allGroups: { title: string; items: Todo[]; tone?: 'danger' }[] = [
    { title: '逾期', items: overdue, tone: 'danger' },
    { title: '今天', items: dueToday },
    { title: '后续', items: later },
    { title: '已完成', items: done },
  ];
  const groups = allGroups.filter((group) => group.items.length > 0);

  const summary =
    pending.length === 0
      ? done.length > 0
        ? '已完成'
        : '暂无待办'
      : `${pending.length} 件未完成${overdue.length > 0 ? ` · ${overdue.length} 件逾期` : ''}`;

  return (
    <View style={styles.root}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.body, { paddingTop: topPad + 10 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topRow}>
          <Text style={styles.title}>待办</Text>
          <CampusScene campus={campus} compact />
          <Pressable onPress={onCreate} hitSlop={8} style={styles.textBtnHit}>
            <Text style={styles.textBtn}>＋ 新建</Text>
          </Pressable>
        </View>
        {/* 空状态那行「暂无待办」已经说明问题了，标题下就不再重复一遍 */}
        {todos.length > 0 ? <Text style={styles.summary}>{summary}</Text> : null}

        {groups.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>暂无待办</Text>
            <Text style={styles.emptyHint}>
              点右上角新建一条；也可在课表空白格处直接添加当日待办。
            </Text>
          </View>
        ) : (
          groups.map((group) => (
            <View key={group.title} style={styles.group}>
              <View style={styles.groupHead}>
                <Text style={[styles.groupTitle, group.tone === 'danger' && styles.danger]}>
                  {group.title}
                </Text>
                <Text style={styles.groupCount}>{group.items.length} 件</Text>
                {/* 「已完成」是个只进不出的池子：给一个明确的出口，但要二次确认 */}
                {group.title === '已完成' && onClearDone ? (
                  <>
                    <View style={styles.spacer} />
                    <Pressable
                      onPress={() => {
                        if (!clearArmed) {
                          setClearArmed(true);
                          return;
                        }
                        setClearArmed(false);
                        onClearDone();
                      }}
                      hitSlop={{ top: 14, bottom: 14, left: 12 }}
                      accessibilityRole="button"
                      accessibilityLabel={
                        clearArmed
                          ? `再次点击确认清理 ${group.items.length} 件已完成待办`
                          : '清理已完成待办'
                      }
                      style={({ pressed }) => [styles.clearHit, pressed && styles.pressed]}
                    >
                      <Text style={[styles.clearText, clearArmed && styles.clearTextArmed]}>
                        {clearArmed ? `确认清理 ${group.items.length} 件` : '清理已完成'}
                      </Text>
                    </Pressable>
                  </>
                ) : null}
              </View>
              {group.items.map((todo) => (
                <TodoRow
                  key={todo.id}
                  todo={todo}
                  today={today}
                  onOpen={() => onOpenTodo(todo)}
                  onToggle={() => onToggleTodo(todo.id)}
                />
              ))}
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const useStyles = themedStyles(({ colors, glassCard }) => StyleSheet.create({
  root: { flex: 1 },
  scroll: { flex: 1 },
  body: { paddingHorizontal: 16, paddingBottom: 20 },
  topRow: { flexDirection: 'row', alignItems: 'center', minHeight: 50 },
  title: {
    fontSize: t.display,
    fontWeight: '700',
    color: colors.ink,
    letterSpacing: -0.7,
  },
  spacer: { flex: 1 },
  textBtnHit: { paddingVertical: 6, paddingLeft: 12 },
  // 和课表页的「＋ 添加」用同一个主色系文字色：两处都指「新建」，不该一个蓝一个红
  textBtn: { fontSize: t.meta, fontWeight: '600', color: colors.primaryInk },
  summary: { fontSize: t.meta, color: colors.inkFaint, marginTop: 3, marginBottom: 8 },
  group: { marginTop: 16 },
  groupHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    paddingBottom: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.lineStrong,
  },
  groupTitle: { fontSize: t.meta, fontWeight: '700', color: colors.ink },
  groupCount: { fontSize: t.micro, color: colors.inkFaint, marginLeft: 8 },
  clearHit: { paddingVertical: 2 },
  clearText: { fontSize: t.micro, fontWeight: '600', color: colors.inkSoft },
  clearTextArmed: { color: colors.danger, fontWeight: '700' },
  danger: { color: colors.danger },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  // 21dp 的圈手指压不住：热区铺到 44dp，再靠负 margin 把圈拉回原来的位置，
  // 右边留出和先前一样的 12dp，行首与文字的间距不变
  checkHit: {
    width: 44,
    height: 44,
    marginLeft: -11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkbox: {
    width: 21,
    height: 21,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  checkboxMark: { fontSize: 12, fontWeight: '700', color: colors.onPrimary, lineHeight: 14 },
  rowMain: { flex: 1, paddingRight: 8 },
  rowName: { fontSize: t.bodyLg, fontWeight: '600', color: colors.ink },
  rowMeta: { fontSize: t.meta, color: colors.inkSoft, marginTop: 3 },
  done: { color: colors.inkFaint, textDecorationLine: 'line-through' },
  overdue: { color: colors.danger },
  empty: {
    marginTop: 22,
    padding: 18,
    borderRadius: radius.card,
    ...glassCard,
  },
  emptyTitle: { fontSize: t.title, fontWeight: '600', color: colors.ink },
  emptyHint: { marginTop: 6, fontSize: t.body, lineHeight: 21, color: colors.inkSoft },
  pressed: { opacity: 0.66 },
}));
