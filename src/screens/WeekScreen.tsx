import { useRef, useState } from 'react';
import { Animated, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Course, Semester, Todo, Weekday } from '../types';
import { datesOfWeek, formatRange } from '../schedule';
import { describeLead } from '../reminders';
import { backdropDim, colors, glassCard, glassHeader, radius, type as t } from '../theme';
import { safeTop } from '../safeArea';
import { WeekPager, WeekPagerHandle } from '../components/WeekPager';

interface Props {
  semester: Semester;
  courses: Course[];
  todos: Todo[];
  week: number;
  currentWeek: number;
  reminderEnabled: boolean;
  leadMinutes: number;
  scheduledCount: number | null;
  onWeekChange: (week: number) => void;
  onPressCourse: (course: Course) => void;
  onLongPressCourse: (course: Course) => void;
  onPressBlank: (weekday: Weekday, period: number) => void;
  onOpenImport: () => void;
  onOpenSettings: () => void;
  onAddCourse: () => void;
}

export function WeekScreen({
  semester,
  courses,
  todos,
  week,
  currentWeek,
  reminderEnabled,
  leadMinutes,
  scheduledCount,
  onWeekChange,
  onPressCourse,
  onLongPressCourse,
  onPressBlank,
  onOpenImport,
  onOpenSettings,
  onAddCourse,
}: Props) {
  const topPad = safeTop();
  const isCurrent = week === currentWeek;
  const pager = useRef<WeekPagerHandle>(null);
  const atFirst = week <= 1;
  const atLast = week >= semester.totalWeeks;
  /** 点周次标题弹出的周次网格：只能 ±1 的时候，跳到第 12 周要点 11 次 */
  const [pickerOpen, setPickerOpen] = useState(false);

  // 箭头和滑动走同一条路：都交给 pager 做跟手/收尾动画，到头时给一次回弹
  const goPrev = () => pager.current?.goPrev();
  const goNext = () => pager.current?.goNext();

  // 抬头固定在上边，只有底下的内容滚。底面那层薄纱跟着滚动渐显：
  // 没滚时完全透（柔光不被切出一条横边），内容滑到抬头底下才亮起来
  const scrollY = useState(() => new Animated.Value(0))[0];
  const veilOpacity = scrollY.interpolate({
    inputRange: [0, 28],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  return (
    <View style={styles.root}>
      <View style={[styles.header, { paddingTop: topPad + 8 }]}>
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, styles.veil, { opacity: veilOpacity }]}
        />
        <View style={styles.topRow}>
          <Text style={styles.brand}>soyo</Text>
          <View style={styles.spacer} />
          <Pressable
            onPress={onAddCourse}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="添加课程"
            style={styles.textBtnHit}
          >
            <Text style={styles.addBtn}>＋ 添加</Text>
          </Pressable>
          <Pressable
            onPress={onOpenImport}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="导入课表"
            style={styles.textBtnHit}
          >
            <Text style={styles.textBtn}>导入课表</Text>
          </Pressable>
        </View>

        <View style={styles.weekBlock}>
          <View style={styles.weekLine}>
            <Pressable
              onPress={goPrev}
              android_ripple={{ color: colors.primarySoft, radius: 22 }}
              hitSlop={6}
              style={({ pressed }) => [styles.arrowHit, pressed && styles.pressed]}
            >
              <Text style={[styles.arrow, atFirst && styles.arrowOff]}>‹</Text>
            </Pressable>
            <Pressable
              onPress={() => setPickerOpen(true)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={`选择周次，当前第 ${week} 周`}
              accessibilityHint="打开周次列表，可以直接跳到任意一周"
              style={styles.titleHit}
            >
              <Text style={styles.weekTitle}>第 {week} 周</Text>
              <Text style={styles.weekCaret}>▾</Text>
            </Pressable>
            <Pressable
              onPress={goNext}
              android_ripple={{ color: colors.primarySoft, radius: 22 }}
              hitSlop={6}
              style={({ pressed }) => [styles.arrowHit, pressed && styles.pressed]}
            >
              <Text style={[styles.arrow, atLast && styles.arrowOff]}>›</Text>
            </Pressable>
          </View>

          <View style={styles.weekMeta}>
            <Text style={styles.weekRange}>{formatRange(datesOfWeek(week, semester))}</Text>
            {isCurrent ? (
              <View style={styles.nowPill}>
                <Text style={styles.nowPillText}>本周</Text>
              </View>
            ) : (
              <Pressable onPress={() => onWeekChange(currentWeek)} hitSlop={10}>
                <Text style={styles.jump}>回到本周</Text>
              </Pressable>
            )}
          </View>
        </View>
      </View>

      <Animated.ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.body}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
          useNativeDriver: false,
        })}
      >
        {courses.length > 0 ? (
          <Text style={styles.hint}>课块直接显示教室与老师 · 长按编辑 · 点空格新增 · 左右滑动换周</Text>
        ) : null}

        {reminderEnabled ? (
          <Pressable
            onPress={onOpenSettings}
            style={({ pressed }) => [styles.reminderLine, pressed && styles.pressed]}
          >
            <View style={styles.reminderDot} />
            <Text style={styles.reminderText}>
              课前提醒 · {describeLead(leadMinutes)}
              {scheduledCount !== null && scheduledCount > 0 ? ` · 已排 ${scheduledCount} 条` : ''}
            </Text>
            <Text style={styles.reminderChevron}>›</Text>
          </Pressable>
        ) : null}

        {courses.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>课表为空</Text>
            <Text style={styles.emptyBody}>
              可从右上角「导入课表」载入，也可点「＋ 添加」。
            </Text>
          </View>
        ) : null}

        <WeekPager
          ref={pager}
          semester={semester}
          courses={courses}
          week={week}
          onWeekChange={onWeekChange}
          onPressCourse={onPressCourse}
          onLongPressCourse={onLongPressCourse}
          todos={todos}
          onPressBlank={onPressBlank}
        />
      </Animated.ScrollView>

      {/* 周次直选：从第 1 周跳到第 12 周，以前要点 11 次箭头 */}
      <Modal
        visible={pickerOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setPickerOpen(false)}
      >
        <View style={styles.pickerRoot}>
          <Pressable style={styles.pickerBackdrop} onPress={() => setPickerOpen(false)} />
          <View style={styles.pickerCard}>
            <Text style={styles.pickerTitle}>跳到第几周</Text>
            <Text style={styles.pickerSub}>
              共 {semester.totalWeeks} 周 · 浅底是本周
            </Text>
            <ScrollView
              contentContainerStyle={styles.pickerGrid}
              showsVerticalScrollIndicator={false}
            >
              {Array.from({ length: semester.totalWeeks }, (_, i) => i + 1).map((w) => {
                const isNow = w === currentWeek;
                const isPicked = w === week;
                return (
                  <Pressable
                    key={w}
                    onPress={() => {
                      onWeekChange(w);
                      setPickerOpen(false);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`第 ${w} 周${isNow ? '，本周' : ''}${isPicked ? '，当前' : ''}`}
                    style={({ pressed }) => [
                      styles.pickerCell,
                      isNow && styles.pickerCellNow,
                      isPicked && styles.pickerCellPicked,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text
                      style={[
                        styles.pickerCellText,
                        isNow && styles.pickerCellTextNow,
                        isPicked && styles.pickerCellTextPicked,
                      ]}
                    >
                      {w}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <Pressable
              onPress={() => setPickerOpen(false)}
              accessibilityRole="button"
              accessibilityLabel="关闭周次选择"
              style={({ pressed }) => [styles.pickerClose, pressed && styles.pressed]}
            >
              <Text style={styles.pickerCloseText}>取消</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { flex: 1 },
  body: { paddingBottom: 20 },
  header: { paddingBottom: 6 },
  veil: {
    ...glassHeader,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  brand: { fontSize: 17, fontWeight: '700', color: colors.ink, letterSpacing: 2 },
  spacer: { flex: 1 },
  textBtnHit: { paddingVertical: 8, paddingLeft: 14 },
  textBtn: { fontSize: t.meta, fontWeight: '600', color: colors.link },
  addBtn: { fontSize: t.meta, fontWeight: '700', color: colors.primaryInk },
  weekBlock: { paddingHorizontal: 16, marginTop: 6 },
  weekLine: { flexDirection: 'row', alignItems: 'center' },
  arrowHit: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 2,
  },
  titleHit: { paddingVertical: 2, flexDirection: 'row', alignItems: 'center' },
  weekCaret: {
    fontSize: t.micro + 2,
    color: colors.inkFaint,
    marginLeft: 2,
    marginRight: 4,
    lineHeight: 16,
  },
  arrow: { fontSize: t.title, color: colors.inkSoft, lineHeight: 20 },
  arrowOff: { opacity: 0.25 },
  weekTitle: {
    fontSize: t.display,
    fontWeight: '700',
    color: colors.ink,
    letterSpacing: -0.6,
    marginLeft: 4,
    marginRight: 4,
    fontVariant: ['tabular-nums'],
  },
  weekMeta: { flexDirection: 'row', alignItems: 'center', marginTop: 2, marginLeft: 38 },
  weekRange: { fontSize: t.meta, color: colors.inkSoft },
  nowPill: {
    marginLeft: 8,
    paddingHorizontal: 8,
    paddingVertical: 1.5,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
  },
  nowPillText: { fontSize: t.micro, fontWeight: '700', color: colors.primaryInk },
  jump: { fontSize: t.micro + 0.5, color: colors.link, marginLeft: 10, fontWeight: '600' },
  reminderLine: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    marginHorizontal: 16,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: radius.card,
    ...glassCard,
  },
  reminderDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.primary,
    marginRight: 8,
  },
  reminderText: { flex: 1, fontSize: t.meta, color: colors.inkSoft },
  reminderChevron: { fontSize: 16, color: colors.inkFaint, marginLeft: 6 },
  hint: {
    marginTop: 10,
    paddingHorizontal: 16,
    fontSize: t.micro,
    lineHeight: 16,
    color: colors.inkFaint,
  },
  empty: {
    marginTop: 12,
    marginHorizontal: 16,
    padding: 18,
    borderRadius: radius.card,
    ...glassCard,
  },
  emptyTitle: { fontSize: t.title, fontWeight: '600', color: colors.ink },
  emptyBody: {
    marginTop: 6,
    fontSize: t.meta,
    lineHeight: 20,
    color: colors.inkSoft,
  },
  pressed: { opacity: 0.7 },
  pickerRoot: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  pickerBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    ...backdropDim,
  },
  pickerCard: {
    width: '84%',
    maxHeight: '74%',
    paddingTop: 18,
    paddingBottom: 10,
    borderRadius: radius.card,
    ...glassCard,
  },
  pickerTitle: {
    paddingHorizontal: 20,
    fontSize: t.title,
    fontWeight: '700',
    color: colors.ink,
  },
  pickerSub: {
    paddingHorizontal: 20,
    marginTop: 4,
    fontSize: t.micro,
    color: colors.inkSoft,
  },
  pickerGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingTop: 14,
    paddingBottom: 6,
  },
  pickerCell: {
    width: 46,
    height: 42,
    margin: 4,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  pickerCellNow: { backgroundColor: colors.primarySoft, borderColor: colors.primarySoft },
  pickerCellPicked: { backgroundColor: colors.primary, borderColor: colors.primary },
  pickerCellText: {
    fontSize: t.body,
    fontWeight: '600',
    color: colors.inkSoft,
    fontVariant: ['tabular-nums'],
  },
  pickerCellTextNow: { color: colors.primaryInk },
  pickerCellTextPicked: { color: colors.onPrimary },
  pickerClose: { alignSelf: 'center', paddingHorizontal: 20, paddingVertical: 10 },
  pickerCloseText: { fontSize: t.body, color: colors.inkSoft },
});
