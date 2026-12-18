import { useEffect, useState } from 'react';
import { Animated, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Course, Semester, WEEKDAY_LABELS } from '../types';
import { describeWeeks, formatWeeks, isRegularWeeks } from '../schedule';
import { radius, type as t, themedStyles } from '../theme';
import { useSheetDrag } from './useSheetDrag';

type Props = {
  course: Course | null;
  semester: Semester;
  onClose: () => void;
  onEdit: (course: Course) => void;
  onDelete: (course: Course) => void;
};

/**
 * 课程详情弹层。
 *
 * 为什么不用 Alert：react-native-web 的 Alert 是空壳（`static alert() {}`），
 * 在浏览器里点了完全没有反应。所以详情、删除确认全部自绘，Web 与原生同一套。
 */
export function CourseDetailSheet({ course, semester, onClose, onEdit, onDelete }: Props) {
  const styles = useStyles();
  const [armed, setArmed] = useState(false);
  const { translateY, dragHandlers } = useSheetDrag(onClose);

  const open = course !== null;

  // 每次重新打开都复位。只盯 course.id 是盯不住的：
  // 关掉再打开同一门课时 id 根本没变，会带着上一次的 armed 直接删掉。
  useEffect(() => {
    if (open) setArmed(false);
  }, [open]);

  // 「再点一次」只在几秒内算数：放着不管就自动撤销，手滑也不会误删。
  useEffect(() => {
    if (!armed) return undefined;
    const timer = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(timer);
  }, [armed]);

  if (!course) return null;

  const start = semester.periods.find((p) => p.period === course.periodStart);
  const end = semester.periods.find((p) => p.period === course.periodEnd);
  const timeText = start && end ? `${start.start} – ${end.end}` : '—';
  const periodText =
    course.periodStart === course.periodEnd
      ? `第 ${course.periodStart} 节`
      : `第 ${course.periodStart}–${course.periodEnd} 节`;

  const weeks = describeWeeks(course.weeks);
  const parityWord =
    weeks.parity === 'odd' ? '单周' : weeks.parity === 'even' ? '双周' : '每周';
  // 导入来的课周次带缺口，「起止 + 单双」说出来是假的：有缺口就把真实周次列出来
  const weeksText = !isRegularWeeks(course.weeks)
    ? `第 ${formatWeeks(course.weeks)} 周　不规则`
    : weeks.startWeek === weeks.endWeek
      ? `第 ${weeks.startWeek} 周`
      : `第 ${weeks.startWeek}–${weeks.endWeek} 周　${parityWord}`;

  const rows: { label: string; value: string }[] = [
    { label: '时间', value: `${WEEKDAY_LABELS[course.weekday]}　${periodText}　${timeText}` },
    { label: '周次', value: `${weeksText}（共 ${course.weeks.length} 次）` },
    { label: '教师', value: course.teacher?.trim() || '—' },
    { label: '地点', value: course.location?.trim() || '—' },
  ];

  if (course.bring) rows.push({ label: '携带', value: course.bring });
  if (course.byWeek) {
    rows.push({ label: '说明', value: '教师和地点按所选课次显示，编辑会修改整门课。' });
  }

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      onRequestClose={onClose}
      // 安卓 edge-to-edge 下不加这一项，状态栏那条不会跟着压暗
      statusBarTranslucent
    >
      <View style={styles.root}>
        {/*
          背景单独摊一层、不和 sheet 同父：早先是 Pressable 直接包住 sheet，
          点详情行或空白处都会顺带把弹层关掉。
        */}
        <Pressable style={styles.backdrop} onPress={onClose} />
        <Animated.View style={[styles.sheet, { transform: [{ translateY }] }]}>
          <View style={styles.dragArea} {...dragHandlers}>
            <View style={styles.handle} />
          </View>
          {/* 色条跟标题同一条左竖线，不再和居中的把手挤在一起像块残留装饰 */}
          <View style={[styles.bar, { backgroundColor: course.color }]} />

          {/* 课程备注可以很长，早先直接铺在卡片里会被屏幕下沿切掉 —— 内容区改成可滚 */}
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.body}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.head}>
              <Text style={[styles.name, styles.headName]}>{course.name}</Text>
              {/* 关闭统一放右上角，底部不再留一颗「关闭」 */}
              <Pressable
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel="关闭课程详情"
                style={({ pressed }) => [styles.closeHit, pressed && styles.pressed]}
              >
                <Text style={styles.closeText}>关闭</Text>
              </Pressable>
            </View>

            <View style={styles.rows}>
              {rows.map((r) => (
                <View key={r.label} style={styles.row}>
                  <Text style={styles.rowLabel}>{r.label}</Text>
                  <Text style={styles.rowValue}>{r.value}</Text>
                </View>
              ))}
            </View>

            {course.note?.trim() ? <Text style={styles.note}>{course.note}</Text> : null}

            <Pressable
              onPress={() => onEdit(course)}
              style={({ pressed }) => [styles.editBtn, pressed && styles.pressed]}
            >
              <Text style={styles.editText}>编辑课程</Text>
            </Pressable>

            <Pressable
              onPress={() => {
                if (!armed) {
                  setArmed(true);
                  return;
                }
                onDelete(course);
              }}
              style={({ pressed }) => [
                styles.deleteBtn,
                armed && styles.deleteBtnArmed,
                pressed && styles.pressed,
              ]}
            >
              <Text style={[styles.deleteText, armed && styles.deleteTextArmed]}>
                {armed ? '再次点击确认删除' : '删除课程'}
              </Text>
            </Pressable>
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const useStyles = themedStyles(({ colors, sheetSurface, backdropDim }) => StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    ...backdropDim,
  },
  sheet: {
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    paddingHorizontal: 20,
    paddingTop: 10,
    // 内容多了就让里面的 ScrollView 自己滚，卡片最多占 86% 屏高
    maxHeight: '86%',
    ...sheetSurface,
  },
  dragArea: { paddingBottom: 6 },
  handle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.lineStrong,
    marginBottom: 12,
  },
  bar: { height: 4, borderRadius: 2, width: 44, marginBottom: 14 },
  scroll: { flexShrink: 1 },
  body: { paddingBottom: 26 },
  head: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  headName: { flex: 1, marginRight: 8 },
  name: { fontSize: 21, fontWeight: '700', color: colors.ink, letterSpacing: -0.3 },
  rows: { marginTop: 14 },
  row: { flexDirection: 'row', paddingVertical: 8 },
  rowLabel: { width: 44, fontSize: t.meta, color: colors.inkFaint },
  rowValue: { flex: 1, fontSize: t.body, color: colors.ink, lineHeight: 21 },
  note: {
    marginTop: 10,
    fontSize: t.body,
    color: colors.inkSoft,
    lineHeight: 20,
  },
  editBtn: {
    marginTop: 22,
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editText: { fontSize: t.bodyLg, color: colors.onPrimary, fontWeight: '600' },
  deleteBtn: {
    marginTop: 10,
    height: 46,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteBtnArmed: { backgroundColor: colors.danger, borderColor: colors.danger },
  deleteText: { fontSize: t.bodyLg, color: colors.danger, fontWeight: '600' },
  deleteTextArmed: { color: colors.onPrimary },
  closeHit: { minWidth: 44, minHeight: 44, alignItems: 'flex-end', justifyContent: 'center' },
  closeText: { fontSize: t.body, color: colors.inkSoft, fontWeight: '600' },
  pressed: { opacity: 0.7 },
}));
