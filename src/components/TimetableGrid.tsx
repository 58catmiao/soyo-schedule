import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Course, Semester, Todo, WEEKDAY_LABELS, WEEKDAYS, Weekday } from '../types';
import { coursesInWeek, datesOfWeek, toISODate } from '../schedule';
import { pendingCountOn } from '../todos';
import { planBlockText } from '../courseText';
import { colors, glassCard, radius, type as t } from '../theme';

const LABEL_W = 16;
const CELL_H = 58;

interface Props {
  semester: Semester;
  courses: Course[];
  week: number;
  onPressCourse: (course: Course) => void;
  onLongPressCourse: (course: Course) => void;
  /** 仅用于表头的小圆点：某天有待办就让日期下面亮一个点 */
  todos?: Todo[];
  /** 点空白格子：传回星期和节次，由调用方决定加课还是加待办 */
  onPressBlank?: (weekday: Weekday, period: number) => void;
}

/**
 * 一周课表：整块是一张毛玻璃卡，格线极淡，课块自己带颜色。
 * 课表是本 App 的正脸，玻璃卡把它和柔光底分开，扫起来不费眼。
 */
export function TimetableGrid({
  semester,
  courses,
  week,
  onPressCourse,
  onLongPressCourse,
  todos,
  onPressBlank,
}: Props) {
  const { width: windowWidth } = useWindowDimensions();
  // 用实际量到的容器宽度，而不是窗口宽度：Web 上有滚动条会吃掉十几像素，
  // 用窗口宽度算列宽会让最右一列被裁掉。量到之前先拿窗口宽度顶一下。
  const [measured, setMeasured] = useState(0);
  const width = measured || windowWidth;
  const dayW = (width - LABEL_W) / 7;
  // 每个格子都带一条 0.5 的右描边，而宽度里不含描边 —— 减掉它，整行才刚好铺满
  const HAIR = StyleSheet.hairlineWidth;
  const dayCellW = dayW - HAIR;
  const labelCellW = LABEL_W - HAIR;
  const dates = useMemo(() => datesOfWeek(week, semester), [week, semester]);
  const todayIso = toISODate(new Date());
  const periods = semester.periods;
  const blocks = useMemo(() => coursesInWeek(courses, week), [courses, week]);

  return (
    <View style={styles.card}>
      <View
        onLayout={(e) => {
          const w = Math.round(e.nativeEvent.layout.width);
          if (w > 0 && w !== measured) setMeasured(w);
        }}
      >
        {/* 星期表头 */}
        <View style={styles.headerRow}>
          <View style={[styles.headerCell, styles.headerLabelCell, { width: labelCellW }]}>
            <Text style={styles.headerLabelText}>周</Text>
          </View>
          {WEEKDAYS.map((wd, i) => {
            const isToday = toISODate(dates[i]) === todayIso;
            const todoDots = todos ? pendingCountOn(todos, toISODate(dates[i])) : 0;
            return (
              <View
                key={wd}
                style={[styles.headerCell, { width: dayCellW }, isToday && styles.headerCellToday]}
              >
                <Text style={[styles.headerWeekday, isToday && styles.headerTextToday]}>
                  {WEEKDAY_LABELS[wd]}
                </Text>
                <Text style={[styles.headerDate, isToday && styles.headerTextToday]}>
                  {dates[i].getDate()}
                </Text>
                {todoDots > 0 ? <View style={styles.headerTodoDot} /> : null}
              </View>
            );
          })}
        </View>

        {/* 课表主体：先铺格子，再把课块绝对定位盖上去 */}
        <View style={{ height: periods.length * CELL_H }}>
          {periods.map((slot) => (
            <View key={slot.period} style={styles.row}>
              <View style={[styles.cell, styles.labelCell, { width: labelCellW }]}>
                <Text style={styles.labelText}>{slot.period}</Text>
              </View>
              {WEEKDAYS.map((wd) => (
                <Pressable
                  key={wd}
                  accessibilityRole={onPressBlank ? 'button' : undefined}
                  accessibilityLabel={
                    onPressBlank ? `周${WEEKDAY_LABELS[wd]} 第 ${slot.period} 节，空白处` : undefined
                  }
                  onPress={onPressBlank ? () => onPressBlank(wd, slot.period) : undefined}
                  style={[styles.cell, { width: dayCellW }]}
                />
              ))}
            </View>
          ))}

          {blocks.map((course) => {
            const top = (course.periodStart - 1) * CELL_H;
            // 数据万一写反（periodEnd < periodStart），也照着至少一节的高度画，
            // 别算出负高度让课块直接消失
            const span = Math.max(1, course.periodEnd - course.periodStart + 1);
            const height = span * CELL_H;
            const left = LABEL_W + (course.weekday - 1) * dayW;
            const periodsText =
              course.periodStart === course.periodEnd
                ? `第 ${course.periodStart} 节`
                : `第 ${course.periodStart}–${course.periodEnd} 节`;
            // 课块里直接读出课程、地点、老师，不用点进详情
            const text = planBlockText({
              span,
              cellH: CELL_H,
              location: course.location,
              teacher: course.teacher,
            });
            return (
              <Pressable
                key={course.id}
                accessibilityRole="button"
                accessibilityLabel={`${course.name}，周${WEEKDAY_LABELS[course.weekday]}，${periodsText}${
                  text.room ? `，${text.room}` : ''
                }${text.teacher ? `，${text.teacher}` : ''}`}
                onPress={() => onPressCourse(course)}
                onLongPress={() => onLongPressCourse(course)}
                style={({ pressed }) => [
                  styles.block,
                  {
                    top: top + 1,
                    height: height - 2,
                    left: left + 1,
                    width: dayW - 2,
                    backgroundColor: course.color,
                  },
                  pressed && styles.blockPressed,
                ]}
              >
                <Text numberOfLines={text.nameLines} style={styles.blockName}>
                  {course.name}
                </Text>
                {text.room ? (
                  <Text numberOfLines={1} style={styles.blockMeta}>
                    {text.room}
                  </Text>
                ) : null}
                {text.teacher ? (
                  <Text numberOfLines={1} style={styles.blockMeta}>
                    {text.teacher}
                  </Text>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 4,
    marginTop: 12,
    borderRadius: radius.card,
    overflow: 'hidden',
    ...glassCard,
  },
  headerRow: {
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  headerCell: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  headerLabelCell: {
    justifyContent: 'center',
  },
  headerCellToday: {
    backgroundColor: colors.primarySoft,
  },
  headerLabelText: {
    fontSize: 10,
    color: colors.inkFaint,
  },
  headerWeekday: {
    fontSize: 11,
    color: colors.inkSoft,
  },
  headerDate: {
    fontSize: t.meta,
    fontWeight: '700',
    color: colors.ink,
    marginTop: 1,
    fontVariant: ['tabular-nums'],
  },
  headerTextToday: {
    color: colors.primaryInk,
  },
  headerTodoDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.link,
    marginTop: 2,
  },
  row: {
    flexDirection: 'row',
  },
  cell: {
    height: CELL_H,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  labelCell: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  labelText: {
    fontSize: t.micro,
    color: colors.inkFaint,
    fontVariant: ['tabular-nums'],
  },
  block: {
    position: 'absolute',
    borderRadius: radius.block,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.75)',
    // 列宽只有五十来像素，左右内边距必须抠着给：省下来的每一点都是课程名的字宽
    paddingLeft: 3,
    paddingRight: 3,
    paddingTop: 3,
    paddingBottom: 3,
    overflow: 'hidden',
  },
  blockPressed: { opacity: 0.72 },
  /** 行高写死：courseText.planBlockText 是按这两个数算行数的，改一个就得改另一个 */
  blockName: {
    fontSize: 10.5,
    lineHeight: 12.2,
    fontWeight: '700',
    letterSpacing: -0.2,
    color: colors.ink,
  },
  blockMeta: {
    fontSize: 10.5,
    lineHeight: 12,
    fontWeight: '500',
    color: '#3E4A57',
  },
});
