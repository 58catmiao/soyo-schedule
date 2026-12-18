import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Course, Exam, Semester, Todo, Weekday } from '../types';
import { datesOfWeek, formatRange, toISODate, weekOfDate } from '../schedule';
import { nextClass, examCountdown } from '../day';
import { DayPanel } from '../components/DayPanel';
import { FreePanel } from '../components/FreePanel';
import { radius, type as t, themedStyles, useTheme } from '../theme';
import { safeTop } from '../safeArea';
import type { Campus } from '../campus';
import type { TermPhase } from '../skin';
import { CampusScene, TermAccent } from '../components/CampusScene';
import { WeekPager, WeekPagerHandle } from '../components/WeekPager';

/**
 * 操作提示的展示计数：它一出就是两行，老用户早就会了，只在前几次开屏给新用户看。
 * 存取直接走 AsyncStorage —— 这里是本 App 的统一持久化层（权限引导的一次性标记也这么存）。
 */
const HINT_KEY = 'soyo.weekHint.v1';
const HINT_TIMES = 3;

interface Props {
  campus: Campus;
  phase: TermPhase | null;
  semester: Semester;
  courses: Course[];
  todos: Todo[];
  week: number;
  currentWeek: number;
  now: Date;
  weather: string;
  exam?: Exam;
  onExams: () => void;
  onWeekChange: (week: number) => void;
  onPressCourse: (course: Course) => void;
  onLongPressCourse: (course: Course) => void;
  onPressBlank: (weekday: Weekday, period: number) => void;
  onOpenImport: () => void;
  onAddCourse: () => void;
}

export function WeekScreen({
  campus,
  phase,
  semester,
  courses,
  todos,
  week,
  currentWeek,
  now,
  weather,
  exam,
  onExams,
  onWeekChange,
  onPressCourse,
  onLongPressCourse,
  onPressBlank,
  onOpenImport,
  onAddCourse,
}: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const topPad = safeTop();
  const actual = weekOfDate(now, semester);
  const isCurrent = week === actual;
  const [day, setDay] = useState<Date | null>(null);
  const [freeWeek, setFreeWeek] = useState<number | null>(null);
  const showNext = isCurrent || (actual === 0 && week === 1);
  const next = useMemo(() => showNext ? nextClass(courses, semester, now) : null,
    [showNext, courses, semester, now]);
  const todayIso = toISODate(now);
  const term = { semester, courses };
  const pager = useRef<WeekPagerHandle>(null);
  const atFirst = week <= 1;
  const atLast = week >= semester.totalWeeks;
  const [pickerOpen, setPickerOpen] = useState(false);
  // 有课时只在前几次显示操作提示，用户可永久收起。
  const [hintVisible, setHintVisible] = useState(false);
  /** 一次会话只记一次数：课表从空到有课会重新触发下面的 effect，别连着加几次 */
  const hintCounted = useRef(false);

  useEffect(() => {
    // 课表空着时提示本来就不显示，这时候计数会把次数白白用掉
    if (courses.length === 0 || hintCounted.current) return;
    hintCounted.current = true;
    let alive = true;
    AsyncStorage.getItem(HINT_KEY)
      .then((raw) => {
        const seen = Number.parseInt(raw ?? '0', 10) || 0;
        if (!alive || seen >= HINT_TIMES) return;
        setHintVisible(true);
        // 计数写失败只影响下次是否还提示，这次照常显示
        AsyncStorage.setItem(HINT_KEY, String(seen + 1)).catch(() => {});
      })
      .catch(() => {
        // 读不出来就当作已经看过：宁可少提示一次，也别每次开屏都冒出来
      });
    return () => {
      alive = false;
    };
  }, [courses.length]);

  /** 点 × 收起并记成已看满：之后不再出现 */
  const dismissHint = () => {
    setHintVisible(false);
    AsyncStorage.setItem(HINT_KEY, String(HINT_TIMES)).catch(() => {});
  };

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
          style={[StyleSheet.absoluteFill, styles.veil, { backgroundColor: campus.paper, opacity: veilOpacity }]}
        />
        <View style={styles.topRow}>
          <Text style={styles.brand}>soyo</Text>
          <View style={styles.signature}><TermAccent phase={phase} /></View>
          <Pressable accessibilityRole="button" style={styles.textBtnHit} onPress={() => setFreeWeek(week)}>
            <Text style={styles.textBtn}>找空闲</Text>
          </Pressable>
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
          <View style={styles.weekText}>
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
              {actual < 1 || actual > semester.totalWeeks ? (
                <Text style={styles.jump}>{actual < 1 ? '尚未开学' : '学期结束'}</Text>
              ) : isCurrent ? (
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
          <CampusScene campus={campus} />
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
        {exam && (
          <Pressable accessibilityRole="button" onPress={onExams} style={styles.reminderLine}>
            <View style={styles.spacer}>
              <Text style={styles.focusLabel}>{examCountdown(exam, now)} · {exam.date.slice(5)} {exam.time}</Text>
              <Text style={styles.focusName}>{exam.name}{exam.room && ' · ' + exam.room}</Text>
            </View>
            <Text style={styles.reminderChevron}>›</Text>
          </Pressable>
        )}
        {next ? (
          <Pressable accessibilityRole="button" onPress={() => onPressCourse(next.course)}
            style={({ pressed }) => [styles.reminderLine, pressed && styles.pressed]}>
            <View style={[styles.rail, { backgroundColor: next.course.color }]} />
            <View style={styles.spacer}>
              <Text style={styles.focusLabel}>{next.when} · {next.countdown}</Text>
              <Text style={styles.focusName} numberOfLines={2}>{next.course.name}</Text>
              <Text style={styles.focusRoom} numberOfLines={2}>
                {[next.today && next.time, next.course.location || '教室未定', next.course.bring && '带上' + next.course.bring].filter(Boolean).join(' · ')}
              </Text>
            </View>
            {next.today && !!weather && <Text style={styles.weather}>{weather.replace('℃ ', '℃\n')}</Text>}
            <Text style={styles.reminderChevron}>›</Text>
          </Pressable>
        ) : isCurrent && courses.length > 0 ? (
          <Text style={styles.freeText}>未来两周没有待上课程</Text>
        ) : null}
        {courses.length > 0 && hintVisible ? (
          <View style={styles.hintRow}>
            <Text style={styles.hint}>点日期看全天 · 长按编辑 · 点空格新增 · 滑动换周</Text>
            <Pressable
              onPress={dismissHint}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="关闭操作提示"
              style={styles.hintClose}
            >
              <Text style={styles.hintCloseText}>×</Text>
            </Pressable>
          </View>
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
          todayIso={todayIso}
          highlight={next ? { id: next.course.id, week: next.week } : undefined}
          onDay={setDay}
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

      {day && <DayPanel term={term} todos={todos} date={day} now={now}
        close={() => setDay(null)}
        open={(course) => { setDay(null); onPressCourse(course); }}
        compare={() => { setFreeWeek(weekOfDate(day, semester)); setDay(null); }} />}
      {freeWeek !== null && <FreePanel term={term} week={freeWeek} close={() => setFreeWeek(null)} />}

      {/* 周次直选：从第 1 周跳到第 12 周，以前要点 11 次箭头 */}
      <Modal
        visible={pickerOpen}
        transparent
        animationType="fade"
        // Android edge-to-edge：不加这个，状态栏那条会在弹层顶上露出一道白
        statusBarTranslucent
        onRequestClose={() => setPickerOpen(false)}
      >
        <View style={styles.pickerRoot}>
          <Pressable style={styles.pickerBackdrop} onPress={() => setPickerOpen(false)} />
          <View style={styles.pickerCard}>
            <Text style={styles.pickerTitle}>跳到第几周</Text>
            <Text style={styles.pickerSub}>
              共 {semester.totalWeeks} 周 · 实色是正在看的周，浅底是本周
            </Text>
            <ScrollView
              contentContainerStyle={styles.pickerGrid}
              showsVerticalScrollIndicator={false}
            >
              {Array.from({ length: semester.totalWeeks }, (_, i) => i + 1).map((w) => {
                const isNow = w === actual;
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

const useStyles = themedStyles(({ colors, glassHeader, glassCard, backdropDim }) => StyleSheet.create({
  root: { flex: 1 },
  scroll: { flex: 1 },
  body: { paddingBottom: 20 },
  header: { paddingBottom: 12 },
  veil: {
    ...glassHeader,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  topRow: {
    zIndex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  brand: { fontSize: 17, fontWeight: '700', color: colors.ink, letterSpacing: 2 },
  spacer: { flex: 1 },
  textBtnHit: { paddingVertical: 8, paddingLeft: 14 },
  textBtn: { fontSize: t.meta, fontWeight: '600', color: colors.link },
  addBtn: {
    fontSize: t.meta,
    fontWeight: '700',
    color: colors.onPrimary,
    backgroundColor: colors.primary,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  signature: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  weekBlock: { paddingLeft: 16, marginTop: 6, flexDirection: 'row' },
  // 给两位周次保留宽度，9 → 10 周不会挤动右边的钟楼。
  weekText: { minWidth: 206, zIndex: 1 },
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
    marginTop: 6,
    marginHorizontal: 16,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: radius.card,
    ...glassCard,
  },
  rail: { width: 5, alignSelf: 'stretch', borderRadius: 3, marginRight: 12 },
  focusLabel: { fontSize: t.meta, fontWeight: '700', color: colors.primaryInk },
  focusName: { fontSize: t.title, fontWeight: '700', lineHeight: 23, color: colors.ink, marginTop: 3 },
  focusRoom: { fontSize: t.meta, lineHeight: 18, color: colors.inkSoft, marginTop: 2 },
  weather: { fontSize: t.micro, color: colors.inkSoft, maxWidth: '32%', paddingLeft: 6, lineHeight: 17, textAlign: 'right' },
  freeText: { fontSize: t.meta, color: colors.inkSoft, paddingHorizontal: 18, paddingTop: 12 },
  reminderChevron: { fontSize: 16, color: colors.inkFaint, marginLeft: 6 },
  hintRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 10,
    backgroundColor: colors.glass,
    borderRadius: radius.pill,
    paddingVertical: 4,
    marginHorizontal: 10,
    paddingLeft: 10,
    paddingRight: 4,
  },
  hint: { flex: 1, fontSize: t.micro, lineHeight: 16, color: colors.inkSoft },
  hintClose: { paddingHorizontal: 8, paddingVertical: 1 },
  hintCloseText: { fontSize: t.meta, lineHeight: 16, color: colors.inkFaint },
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
}));
