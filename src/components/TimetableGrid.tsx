import { memo, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Course, Semester, Todo, WEEKDAY_LABELS, WEEKDAYS, Weekday } from '../types';
import { coursesInWeek, datesOfWeek, toISODate } from '../schedule';
import { pendingCountOn } from '../todos';
import {
  fitName,
  META_LINE,
  NAME_LINE,
  NAME_TRACK,
  NAME_TRACK_NARROW,
  planBlockText,
} from '../courseText';
import { radius, type as t, courseNightColor, themedStyles, useTheme } from '../theme';

const LABEL_W = 16;
const CELL_H = 58;

interface Props {
  semester: Semester;
  courses: Course[];
  week: number;
  todayIso: string;
  highlight?: string;
  onDay: (date: Date) => void;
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
export const TimetableGrid = memo(function TimetableGrid({
  semester,
  courses,
  week,
  todayIso,
  highlight,
  onDay,
  onPressCourse,
  onLongPressCourse,
  todos,
  onPressBlank,
}: Props) {
  const styles = useStyles();
  const { dark } = useTheme();
  // fontScale 一起取：系统字号调大后一行能塞下的字会变少，裁剪得按实际字号算
  const { width: windowWidth, fontScale } = useWindowDimensions();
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
  const periods = semester.periods;
  const blocks = useMemo(() => coursesInWeek(courses, week), [courses, week]);

  /**
   * 同一格里可能排着两门课（教务系统真有，用户也说过「两门课撞一起」）。
   *
   * 早先所有课块同宽绝对定位、后画的整块盖住先画的，于是表单里那句
   * 「两门课程将重叠显示」是句空话 —— 用户永远看不见第二门。这里把同一天里
   * 会相交的课块分道，按道数平分列宽并排，两门课就都看得见了。
   */
  const placed = useMemo(() => {
    const byDay = new Map<number, Course[]>();
    blocks.forEach((course) => {
      const list = byDay.get(course.weekday) ?? [];
      list.push(course);
      byDay.set(course.weekday, list);
    });
    const out: { course: Course; lane: number; lanes: number }[] = [];
    byDay.forEach((list) => {
      const sorted = [...list].sort(
        (a, b) => a.periodStart - b.periodStart || a.periodEnd - b.periodEnd
      );
      // 先切成互不相接的簇：只有真会撞的那几块要分道，同一天其它的课块照旧占满整格
      let cluster: Course[] = [];
      let clusterEnd = 0;
      const flush = () => {
        if (cluster.length === 0) return;
        const lanes: Course[][] = [];
        const laneOf = new Map<string, number>();
        cluster.forEach((course) => {
          let index = lanes.findIndex(
            (lane) => lane[lane.length - 1].periodEnd < course.periodStart
          );
          if (index < 0) {
            lanes.push([course]);
            index = lanes.length - 1;
          } else {
            lanes[index].push(course);
          }
          laneOf.set(course.id, index);
        });
        cluster.forEach((course) => {
          out.push({ course, lane: laneOf.get(course.id) ?? 0, lanes: lanes.length });
        });
        cluster = [];
        clusterEnd = 0;
      };
      sorted.forEach((course) => {
        if (cluster.length > 0 && course.periodStart > clusterEnd) flush();
        cluster.push(course);
        clusterEnd = Math.max(clusterEnd, course.periodEnd);
      });
      flush();
    });
    return out;
  }, [blocks]);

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
              <Pressable
                key={wd}
                accessibilityRole="button"
                accessibilityLabel={`查看周${WEEKDAY_LABELS[wd]} ${dates[i].getDate()} 日安排`}
                onPress={() => onDay(dates[i])}
                style={[styles.headerCell, { width: dayCellW }, isToday && styles.headerCellToday]}
              >
                <Text style={[styles.headerWeekday, isToday && styles.headerTextToday]}>
                  {WEEKDAY_LABELS[wd]}
                </Text>
                <Text style={[styles.headerDate, isToday && styles.headerTextToday]}>
                  {dates[i].getDate()}
                </Text>
                {todoDots > 0 ? <View style={styles.headerTodoDot} /> : null}
              </Pressable>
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

          {placed.map(({ course, lane, lanes }) => {
            const top = (course.periodStart - 1) * CELL_H;
            // 数据万一写反（periodEnd < periodStart），也照着至少一节的高度画，
            // 别算出负高度让课块直接消失
            const span = Math.max(1, course.periodEnd - course.periodStart + 1);
            const height = span * CELL_H;
            // 与格线留 1px 的边，分道后每道再留 1px 缝，才看得出是两块而不是一块变窄
            const inner = dayW - 2;
            const colW = inner / lanes;
            const left = LABEL_W + (course.weekday - 1) * dayW + 1 + lane * colW;
            const width = lanes > 1 ? Math.max(12, colW - 1) : inner;
            // 半格宽的课块放不下地点和老师，硬塞只会变成「材-4…」，干脆只留课名
            const narrow = lanes > 1;
            // 文字真正能用的宽度：扣掉左右描边（各 1）和左右内边距（窄块是 0）
            const contentW = Math.max(0, width - 2 - (narrow ? 0 : 6));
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
              width: contentW,
              fontSize: t.micro,
              scale: fontScale || 1,
              narrow,
            });
            // 课名按块宽预先裁好，别让 numberOfLines 自己折出「理」「球）」这种孤字末行
            const name = fitName({
              name: course.name,
              width: contentW,
              lines: text.nameLines,
              fontSize: t.micro,
              letterSpacing: narrow ? NAME_TRACK_NARROW : NAME_TRACK,
              scale: fontScale || 1,
            });
            return (
              <Pressable
                key={course.id}
                accessibilityRole="button"
                accessibilityLabel={`${course.name}，周${WEEKDAY_LABELS[course.weekday]}，${periodsText}${
                  text.room ? `，${text.room}` : ''
                }${text.teacher ? `，${text.teacher}` : ''}${narrow ? '，与另一门课同时段' : ''}`}
                onPress={() => onPressCourse(course)}
                onLongPress={() => onLongPressCourse(course)}
                style={({ pressed }) => [
                  styles.block,
                  narrow && styles.blockNarrow,
                  {
                    top: top + 1,
                    height: height - 2,
                    left,
                    width,
                    backgroundColor: dark ? courseNightColor(course.color) : course.color,
                  },
                  course.id === highlight && styles.highlight,
                  pressed && styles.blockPressed,
                ]}
              >
                <Text
                  numberOfLines={text.nameLines}
                  style={[styles.blockName, narrow && styles.blockNameNarrow]}
                >
                  {name}
                </Text>
                {!narrow && text.room ? (
                  <Text numberOfLines={1} ellipsizeMode="tail" style={styles.blockMeta}>
                    {text.room}
                  </Text>
                ) : null}
                {!narrow && text.teacher ? (
                  <Text numberOfLines={1} ellipsizeMode="tail" style={styles.blockMeta}>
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
});

const useStyles = themedStyles(({ colors, dark, glassCard }) => StyleSheet.create({
  highlight: { borderColor: colors.primary },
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
    fontSize: t.micro,
    color: colors.inkFaint,
  },
  headerWeekday: {
    fontSize: t.micro,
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
    borderColor: dark ? colors.line : 'rgba(255,255,255,0.75)',
    // 列宽只有五十来像素，左右内边距必须抠着给：省下来的每一点都是课程名的字宽
    paddingLeft: 3,
    paddingRight: 3,
    // 上下只留 2：56 高的课块扣掉描边后正好 50 = 2 行课名 + 2 行地点老师（各 12.5）排满
    paddingTop: 2,
    paddingBottom: 2,
    overflow: 'hidden',
  },
  blockPressed: { opacity: 0.72 },
  /**
   * 半格宽的课块：左右内边距压到 1，两列并排时还能塞下两个汉字（3 的话一行只剩一个字，
   * 「大学体育」会变成竖排的「大/学/体/育」）。
   */
  blockNarrow: {
    paddingLeft: 0,
    paddingRight: 0,
    borderRadius: 6,
  },
  /** 半格宽的课名：字号已到 11 的下限，靠收字距让 24px 的格子塞下两个汉字、不再一字一行 */
  blockNameNarrow: {
    fontSize: t.micro,
    letterSpacing: NAME_TRACK_NARROW,
  },
  /** 字号行高都从 courseText 取：planBlockText 按这两个数算行数，改一个就得改另一个 */
  blockName: {
    fontSize: t.micro,
    lineHeight: NAME_LINE,
    fontWeight: '700',
    letterSpacing: NAME_TRACK,
    color: colors.ink,
  },
  blockMeta: {
    fontSize: t.micro,
    lineHeight: META_LINE,
    fontWeight: '500',
    color: dark ? colors.inkSoft : '#3E4A57',
  },
}));
