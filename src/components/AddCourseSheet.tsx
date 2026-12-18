import { useEffect, useMemo, useState } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Course, Parity, PARITY_LABELS, Semester, WEEKDAY_LABELS, Weekday, WEEKDAYS } from '../types';
import { describeWeeks, expandWeeks, formatWeeks, isRegularWeeks } from '../schedule';
import { coursePalette, radius, type as t, themedStyles, useTheme } from '../theme';
import { useSheetDrag } from './useSheetDrag';

interface Props {
  visible: boolean;
  semester: Semester;
  /** 现有课表，用来提示时段重叠 */
  courses: Course[];
  /** 传了就是「编辑这门课」，不传就是新增 */
  initial?: Course | null;
  /** 从空白格点进来时预填星期和节次；课程本身仍默认整学期 */
  prefill?: { weekday: Weekday; periodStart: number; periodEnd: number } | null;
  onClose: () => void;
  onSave: (course: Course) => void;
}

function Stepper({
  label,
  value,
  min,
  max,
  suffix,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  suffix?: string;
  onChange: (next: number) => void;
}) {
  const styles = useStyles();
  return (
    <View style={styles.stepper}>
      <Text style={styles.stepperLabel}>{label}</Text>
      <Pressable
        onPress={() => {
          const next = Math.max(min, value - 1);
          // 已经到边界时别再发一次 onChange：周次步进靠 onChange 把 weeksTouched 置真，
          // 点一下不会动的「−」也会让不规则周次被重算成连续周次，保存后凭空多出课。
          if (next !== value) onChange(next);
        }}
        style={({ pressed }) => [styles.stepBtn, pressed && styles.pressed]}
      >
        <Text style={styles.stepBtnText}>−</Text>
      </Pressable>
      <Text style={styles.stepValue}>
        {value}
        {suffix ? <Text style={styles.stepSuffix}>{suffix}</Text> : null}
      </Text>
      <Pressable
        onPress={() => {
          const next = Math.min(max, value + 1);
          if (next !== value) onChange(next);
        }}
        style={({ pressed }) => [styles.stepBtn, pressed && styles.pressed]}
      >
        <Text style={styles.stepBtnText}>+</Text>
      </Pressable>
    </View>
  );
}

export function AddCourseSheet({
  visible,
  semester,
  courses,
  initial,
  prefill,
  onClose,
  onSave,
}: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { translateY, dragHandlers } = useSheetDrag(onClose);
  const [name, setName] = useState('');
  const [teacher, setTeacher] = useState('');
  const [bring, setBring] = useState('');
  const [location, setLocation] = useState('');
  const [weekday, setWeekday] = useState<Weekday>(1);
  const [periodStart, setPeriodStart] = useState(1);
  const [periodEnd, setPeriodEnd] = useState(2);
  const [weekStart, setWeekStart] = useState(1);
  const [weekEnd, setWeekEnd] = useState(semester.totalWeeks);
  const [parity, setParity] = useState<Parity>('all');
  const [colorIndex, setColorIndex] = useState(0);
  /**
   * 编辑导入的课时原样留着的周次。
   * 「起止 + 单双」表达不了带缺口的周次（导入是按每次实际上课日记的），
   * 以前一打开编辑就被 expandWeeks 抹成连续周次，只改个教室也会凭空多出假期周的课块。
   */
  const [keptWeeks, setKeptWeeks] = useState<number[] | null>(null);
  /** 用户动过起止 / 单双周没有：动了才按规则重算，没动就照原样保存 */
  const [weeksTouched, setWeeksTouched] = useState(false);
  /** 就地报错：缺哪一项、提示挂在哪个字段下面 */
  const [error, setError] = useState<{ field: 'name' | 'weeks'; text: string } | null>(null);

  /**
   * 色板。编辑导入的课时它的颜色可能不在色板里，
   * 以前用 indexOf 找不到就落到 0，一保存整门课变浅蓝 —— 把原色补在最后一格保住它。
   */
  const palette = useMemo(() => {
    const extra =
      initial?.color && !coursePalette.includes(initial.color) ? [initial.color] : [];
    return [...coursePalette, ...extra];
  }, [initial]);

  useEffect(() => {
    if (!visible) return;
    setError(null);
    setBring(initial?.bring ?? '');
    if (initial) {
      const kept = [...new Set(initial.weeks)].sort((a, b) => a - b);
      const weeks = describeWeeks(kept);
      setName(initial.name);
      setTeacher(initial.teacher ?? '');
      setLocation(initial.location ?? '');
      setWeekday(initial.weekday);
      setPeriodStart(initial.periodStart);
      setPeriodEnd(initial.periodEnd);
      setWeekStart(weeks.startWeek);
      setWeekEnd(weeks.endWeek);
      setParity(weeks.parity);
      setKeptWeeks(kept);
      setWeeksTouched(false);
      setColorIndex(Math.max(0, palette.indexOf(initial.color)));
      return;
    }
    setName('');
    setTeacher('');
    setLocation('');
    // 从空白格进来的：星期和节次已经点明了，预填比让用户重选一遍省事
    const start = prefill?.periodStart ?? 1;
    const lastPeriod = Math.max(1, semester.periods.length);
    setWeekday(prefill?.weekday ?? 1);
    setPeriodStart(start);
    setPeriodEnd(prefill?.periodEnd ?? Math.min(start + 1, lastPeriod));
    setWeekStart(1);
    setWeekEnd(semester.totalWeeks);
    setParity('all');
    setKeptWeeks(null);
    setWeeksTouched(false);
    setColorIndex(0);
  }, [visible, semester.totalWeeks, semester.periods.length, initial, prefill, palette]);

  const ruleWeeks = useMemo(
    () => expandWeeks(weekStart, weekEnd, parity),
    [weekStart, weekEnd, parity]
  );
  // 没动过起止 / 单双周就照原样存；动了才按新规则重算（这是用户明确要换周次）
  const weeks = keptWeeks && !weeksTouched ? keptWeeks : ruleWeeks;
  const weekSet = useMemo(() => new Set(weeks), [weeks]);
  // 缺口周次：要提示「存的是实际周次」，别让表单里那对起止周冒充真相
  const irregular = keptWeeks !== null && !weeksTouched && !isRegularWeeks(keptWeeks);

  const spanStart = Math.min(periodStart, periodEnd);
  const spanEnd = Math.max(periodStart, periodEnd);

  /**
   * 同一格两门课：星期相同、节次区间相交、周次还要有交集，三条都成立才算真重叠。
   * 只提示、不拦保存 —— 教务系统里确实有同一时段两门课的情况，
   * 要不要叠着排由用户自己决定。
   */
  const conflicts = useMemo(() => {
    if (weekSet.size === 0) return [];
    return courses.filter((course) => {
      if (course.id === initial?.id) return false;
      if (course.weekday !== weekday) return false;
      if (course.periodStart > spanEnd || course.periodEnd < spanStart) return false;
      return course.weeks.some((week) => weekSet.has(week));
    });
  }, [courses, initial?.id, weekday, spanStart, spanEnd, weekSet]);

  const canSave = name.trim().length > 0 && weeks.length > 0;

  const submit = () => {
    if (name.trim().length === 0) {
      setError({ field: 'name', text: '课程名称还没填。' });
      return;
    }
    if (weeks.length === 0) {
      setError({ field: 'weeks', text: '周次是空的：起止周至少各留一周，或者换回「每周」。' });
      return;
    }
    setError(null);
    onSave({
      // 时间戳到毫秒也可能撞（快速连点两下），带一截随机后缀才稳
      id: initial?.id ?? `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      name: name.trim(),
      teacher: teacher.trim() || undefined,
      location: location.trim() || undefined,
      bring: bring.trim() || undefined,
      weekday,
      periodStart: Math.min(periodStart, periodEnd),
      periodEnd: Math.max(periodStart, periodEnd),
      weeks,
      // 用的是这一屏的 palette（可能比色板多一格原色），不是常量 coursePalette
      color: palette[colorIndex % palette.length],
      note: initial?.note,
    });
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable style={styles.backdrop} onPress={onClose} />
        <Animated.View style={[styles.sheet, { transform: [{ translateY }] }]}>
          <View style={styles.dragArea} {...dragHandlers}>
            <View style={styles.handle} />
          </View>
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>{initial ? '编辑课程' : '添加课程'}</Text>
            <Pressable onPress={onClose} hitSlop={12}>
              <Text style={styles.cancel}>取消</Text>
            </Pressable>
          </View>

          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.sheetBody}
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.fieldLabel}>课程名称</Text>
            <TextInput
              value={name}
              onChangeText={(value) => {
                setName(value);
                if (error?.field === 'name') setError(null);
              }}
              placeholder="例如 高等数学 A"
              placeholderTextColor={colors.textTertiary}
              style={[styles.input, error?.field === 'name' && styles.inputError]}
              autoFocus
            />
            {error?.field === 'name' ? <Text style={styles.errorText}>{error.text}</Text> : null}

            <View style={styles.twoCols}>
              <View style={styles.col}>
                <Text style={styles.fieldLabel}>教师</Text>
                <TextInput
                  value={teacher}
                  onChangeText={setTeacher}
                  placeholder="选填"
                  placeholderTextColor={colors.textTertiary}
                  style={styles.input}
                />
              </View>
              <View style={styles.col}>
                <Text style={styles.fieldLabel}>地点</Text>
                <TextInput
                  value={location}
                  onChangeText={setLocation}
                  placeholder="选填"
                  placeholderTextColor={colors.textTertiary}
                  style={styles.input}
                />
              </View>
            </View>

            {initial?.byWeek ? (
              <Text style={styles.fieldLabel}>教务有分周安排。修改教师或地点会统一所有周的对应信息。</Text>
            ) : null}
            <Text style={styles.fieldLabel}>上课要带 · 用于前一晚预告</Text>
            <TextInput
              value={bring} onChangeText={setBring} maxLength={60}
              style={styles.input} placeholder="选填，如实验服、计算器"
              placeholderTextColor={colors.textTertiary}
            />
            <Text style={styles.fieldLabel}>星期</Text>
            <View style={styles.chipRow}>
              {WEEKDAYS.map((wd) => (
                <Pressable
                  key={wd}
                  onPress={() => setWeekday(wd)}
                  style={[styles.chip, weekday === wd && styles.chipActive]}
                >
                  <Text style={[styles.chipText, weekday === wd && styles.chipTextActive]}>
                    {WEEKDAY_LABELS[wd]}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.fieldLabel}>节次</Text>
            <View style={styles.stepperRow}>
              <Stepper label="从" value={periodStart} min={1} max={semester.periods.length} suffix=" 节" onChange={setPeriodStart} />
              <Stepper label="到" value={periodEnd} min={1} max={semester.periods.length} suffix=" 节" onChange={setPeriodEnd} />
            </View>

            <Text style={styles.fieldLabel}>周次</Text>
            <View style={styles.stepperRow}>
              <Stepper
                label="从"
                value={weekStart}
                min={1}
                max={semester.totalWeeks}
                suffix=" 周"
                onChange={(value) => {
                  setWeekStart(value);
                  setWeeksTouched(true);
                  setError(null);
                }}
              />
              <Stepper
                label="到"
                value={weekEnd}
                min={1}
                max={semester.totalWeeks}
                suffix=" 周"
                onChange={(value) => {
                  setWeekEnd(value);
                  setWeeksTouched(true);
                  setError(null);
                }}
              />
            </View>
            <View style={styles.chipRow}>
              {(['all', 'odd', 'even'] as Parity[]).map((p) => (
                <Pressable
                  key={p}
                  onPress={() => {
                    if (p !== parity) setWeeksTouched(true);
                    setParity(p);
                    setError(null);
                  }}
                  style={[styles.chip, parity === p && styles.chipActive]}
                >
                  <Text style={[styles.chipText, parity === p && styles.chipTextActive]}>
                    {PARITY_LABELS[p]}周
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.fieldLabel}>颜色</Text>
            <View style={styles.swatchRow}>
              {palette.map((c, i) => (
                <Pressable
                  key={c}
                  onPress={() => setColorIndex(i)}
                  style={[
                    styles.swatch,
                    { backgroundColor: c },
                    i === colorIndex && styles.swatchActive,
                  ]}
                />
              ))}
            </View>
            {palette.length > coursePalette.length ? (
              <Text style={styles.hint}>
                最后一格是这门课本来的颜色（导入时分的，不在色板里），换掉就找不回来了。
              </Text>
            ) : null}

            <Text style={styles.hint}>
              共 {weeks.length} 次课
              {weeks.length > 0 ? `（第 ${formatWeeks(weeks)} 周）` : ''}
            </Text>
            {irregular ? (
              <Text style={styles.hintNote}>
                这门课每次上课的日期不一样（导入时按实际上课日记的），现在按原周次保存；动了上面的起止周或单双周才会重算。
              </Text>
            ) : null}
            {error?.field === 'weeks' ? <Text style={styles.errorText}>{error.text}</Text> : null}

            {conflicts.length > 0 ? (
              <View style={styles.conflictBox}>
                <Text style={styles.conflictTitle}>该时段已有课程</Text>
                {conflicts.map((course) => {
                  const w = describeWeeks(course.weeks);
                  const span =
                    course.periodStart === course.periodEnd
                      ? `第 ${course.periodStart} 节`
                      : `第 ${course.periodStart}–${course.periodEnd} 节`;
                  return (
                    <Text key={course.id} style={styles.conflictLine} numberOfLines={1}>
                      {course.name} · {span} · 第 {w.startWeek}–{w.endWeek} 周
                    </Text>
                  );
                })}
                <Text style={styles.conflictHint}>仍可保存，两门课会并排挤在同一格。</Text>
              </View>
            ) : null}

            {/* 不挂 disabled：点得动才提示得出缺什么；灰只是「还没填完」的视觉，不是拦路 */}
            <Pressable
              onPress={submit}
              style={({ pressed }) => [
                styles.saveBtn,
                !canSave && styles.saveBtnDisabled,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.saveBtnText}>保存</Text>
            </Pressable>
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const useStyles = themedStyles(({ colors, sheetSurface, backdropDim }) => StyleSheet.create({
  fill: { flex: 1 },
  backdrop: { flex: 1, ...backdropDim },
  sheet: {
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    maxHeight: '88%',
    paddingBottom: 12,
    ...sheetSurface,
  },
  /** 把手下方的整条区域都能拖，比只拖那根 4dp 的细线好按得多 */
  dragArea: { paddingBottom: 8 },
  handle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.lineStrong,
    marginTop: 10,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 6,
  },
  sheetTitle: { fontSize: t.title, fontWeight: '600', color: colors.ink },
  cancel: { fontSize: t.body, color: colors.inkSoft },
  sheetBody: { paddingHorizontal: 20, paddingBottom: 28 },
  fieldLabel: {
    fontSize: t.micro,
    fontWeight: '600',
    color: colors.inkSoft,
    marginTop: 16,
    marginBottom: 6,
  },
  input: {
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.lineStrong,
    paddingHorizontal: 12,
    fontSize: t.bodyLg,
    color: colors.ink,
  },
  inputError: { borderColor: colors.danger, backgroundColor: colors.dangerSoft },
  twoCols: { flexDirection: 'row', gap: 10 },
  col: { flex: 1 },
  chipRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  chip: {
    minWidth: 38,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  chipText: { fontSize: t.meta, color: colors.inkSoft },
  chipTextActive: { color: colors.primaryInk, fontWeight: '700' },
  stepperRow: { flexDirection: 'row', gap: 12, marginBottom: 8 },
  stepper: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.lineStrong,
    borderRadius: 12,
    paddingHorizontal: 8,
    height: 44,
  },
  stepperLabel: { fontSize: t.micro, color: colors.inkFaint },
  stepBtn: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: colors.glass,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.lineStrong,
  },
  stepBtnText: { fontSize: 16, color: colors.ink, lineHeight: 18 },
  stepValue: {
    fontSize: t.body,
    color: colors.ink,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  stepSuffix: { fontSize: t.micro, color: colors.inkFaint, fontWeight: '400' },
  swatchRow: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  swatch: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  swatchActive: { borderColor: colors.ink },
  hint: { fontSize: t.micro, color: colors.inkFaint, marginTop: 14 },
  hintNote: { fontSize: t.micro, color: colors.primaryInk, marginTop: 8, lineHeight: 17 },
  errorText: { fontSize: t.micro, color: colors.danger, marginTop: 6, lineHeight: 17 },
  conflictBox: {
    marginTop: 12,
    paddingVertical: 11,
    paddingHorizontal: 13,
    borderRadius: 12,
    backgroundColor: colors.dangerSoft,
  },
  conflictTitle: { fontSize: t.meta, fontWeight: '700', color: colors.danger },
  conflictLine: { fontSize: t.micro, color: colors.ink, marginTop: 5 },
  conflictHint: { fontSize: t.micro, color: colors.danger, marginTop: 7 },
  saveBtn: {
    marginTop: 20,
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnDisabled: { backgroundColor: colors.disabled },
  saveBtnText: { fontSize: t.bodyLg, fontWeight: '600', color: colors.onPrimary },
  pressed: { opacity: 0.7 },
}));
