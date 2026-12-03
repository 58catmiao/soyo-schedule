/**
 * 学期回顾的统计层。
 *
 * 只依赖 types / schedule / courseText 三个纯函数模块，不引 react-native：
 * 回顾页上每个数字都要能脱离界面在 node 里复算（scripts/verify-recap.js 直接 require 编出来的 js），
 * 界面只负责排版，不再自己过滤或聚合。
 *
 * 口径（和设计稿上的数字一一对应）：
 * - 一节课 = 某门课 weeks 列表里的一周 × 一次上课。连堂几节也只算一节课，
 *   因为「328 节课」数的是去上了几次课，不是坐了多少个 45 分钟。
 * - 周次落在 1..总周数 之外的不算：总周数改小后旧数据会留下更远的周次，
 *   算进去就会出现「总数 330、柱状图加起来 328」的对不上。
 * - 早八 = 从第 1 节开始的那一次课。
 * - 最忙的一周 = 周课时最多的一周，并列取靠前的那一周。
 * - 最常去的教室按「去过几节课」排，和总课时同一个单位；地点取 shortRoom()，没填地点的课不计。
 * - 连堂 = 同一个（周, 星期几）里节次首尾相接的最长一段，长度按节数算；
 *   两门课只要节次接得上（1-2 节接 3-4 节）也算一段。
 */
import { Course, Semester, Weekday } from './types';
import { coursesInWeek } from './schedule';
import { shortRoom } from './courseText';

export interface RoomStat {
  name: string;
  count: number;
}

export interface RecapStats {
  totalSessions: number;
  /** 1 起；一节课都没有时是 0 */
  busiestWeek: number;
  busiestWeekCount: number;
  /** 最忙那一周里每天几节课，下标 0 = 周一 */
  busiestWeekDays: number[];
  earlyCount: number;
  /** 没有一门课填了地点时是空串 */
  topRoom: string;
  topRoomCount: number;
  /** 连续节数；一节课都没有时是 0 */
  longestStreak: number;
  streakWeekday: Weekday | null;
  totalWeeksWithClass: number;
  periodCounts: number[];
  /** 每周课时，下标 0 = 第 1 周，长度 = 总周数（设计稿那排柱子） */
  weekCounts: number[];
  /** 有早八的周（1 起，升序），早八页的点阵按它点亮 */
  earlyWeeks: number[];
  /** 早八按星期几分，下标 0 = 周一 */
  earlyWeekdays: number[];
  /** 去过最多的几个教室，最多三个 */
  rooms: RoomStat[];
  /** 平均每周课时，四舍五入到整数 */
  avgPerWeek: number;
  /** 有课的那几周里最轻的一周；一节课都没有时是 0 */
  lightestWeek: number;
  lightestWeekCount: number;
  /** 最长那一段连堂在哪一周、从第几节到第几节 */
  streakWeek: number;
  streakStartPeriod: number;
  streakEndPeriod: number;
  /** 连堂每一节是哪门课，长度 = longestStreak；两门课交替时按节次列出 */
  streakCourses: string[];
}

/** 同一天里的一节课：占第几节到第几节、哪门课 */
interface Slice {
  start: number;
  end: number;
  name: string;
}

/** 把（周, 星期几）压成一个可直接排序的整数：周在前、星期几在后 */
const DAY_STRIDE = 8;

export function hasRecap(stats: RecapStats): boolean {
  return stats.totalSessions > 0;
}

export function buildRecap(semester: Semester, courses: Course[]): RecapStats {
  const totalWeeks = Math.max(0, Math.floor(semester.totalWeeks));
  const periodTotal = Math.max(0, semester.periods.length);
  const weekCounts: number[] = [];
  const periodCounts = Array.from({ length: periodTotal }, () => 0);
  const earlyWeekdays = Array.from({ length: 7 }, () => 0);
  const earlyWeekSet = new Set<number>();
  const roomCounts = new Map<string, number>();
  const daySlices = new Map<number, Slice[]>();
  let totalSessions = 0;
  let earlyCount = 0;

  // 按周扫而不是按课扫：一周里有几节课就是 weekCounts 的那根柱子，
  // 顺带把这一周的每一节课记进 daySlices，连堂要在「同一天」里找。
  for (let week = 1; week <= totalWeeks; week += 1) {
    const inWeek = coursesInWeek(courses, week);
    weekCounts.push(inWeek.length);
    totalSessions += inWeek.length;

    for (const course of inWeek) {
      const spanStart = Math.max(1, Math.min(course.periodStart, course.periodEnd));
      const spanEnd = Math.max(course.periodStart, course.periodEnd);
      for (let p = spanStart; p <= Math.min(spanEnd, periodTotal); p += 1) {
        periodCounts[p - 1] += 1;
      }

      if (course.periodStart === 1) {
        earlyCount += 1;
        earlyWeekSet.add(week);
        earlyWeekdays[course.weekday - 1] += 1;
      }

      const room = shortRoom(course.location);
      if (room) roomCounts.set(room, (roomCounts.get(room) ?? 0) + 1);

      const key = week * DAY_STRIDE + course.weekday;
      const slice: Slice = { start: spanStart, end: spanEnd, name: course.name };
      const list = daySlices.get(key);
      if (list) list.push(slice);
      else daySlices.set(key, [slice]);
    }
  }

  let busiestWeek = 0;
  let busiestWeekCount = 0;
  weekCounts.forEach((count, index) => {
    if (count > busiestWeekCount) {
      busiestWeekCount = count;
      busiestWeek = index + 1;
    }
  });

  // 最忙那一周按星期几拆开，只有它不是 0 才有意义
  const busiestWeekDays = Array.from({ length: 7 }, () => 0);
  if (busiestWeek > 0) {
    for (const course of coursesInWeek(courses, busiestWeek)) {
      busiestWeekDays[course.weekday - 1] += 1;
    }
  }

  const rooms: RoomStat[] = [...roomCounts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    .slice(0, 3);

  let totalWeeksWithClass = 0;
  let lightestWeek = 0;
  let lightestWeekCount = 0;
  weekCounts.forEach((count, index) => {
    if (count === 0) return;
    totalWeeksWithClass += 1;
    if (lightestWeek === 0 || count < lightestWeekCount) {
      lightestWeek = index + 1;
      lightestWeekCount = count;
    }
  });

  let longestStreak = 0;
  let streakWeekday: Weekday | null = null;
  let streakWeek = 0;
  let streakStartPeriod = 0;
  let streakEndPeriod = 0;

  // 键是「周 × 8 + 星期几」，直接排出来就是时间顺序，并列时自然取靠前的一天
  for (const key of [...daySlices.keys()].sort((a, b) => a - b)) {
    const slices = [...(daySlices.get(key) ?? [])].sort((a, b) => a.start - b.start);
    if (slices.length === 0) continue;
    // 后一节紧接着前一节（或干脆重叠）就算一段，节次之间留空档就断开
    let runStart = slices[0].start;
    let runEnd = slices[0].end;
    const keep = () => {
      const length = runEnd - runStart + 1;
      if (length <= longestStreak) return;
      longestStreak = length;
      streakWeek = Math.floor(key / DAY_STRIDE);
      streakWeekday = (key % DAY_STRIDE) as Weekday;
      streakStartPeriod = runStart;
      streakEndPeriod = runEnd;
    };
    for (let i = 1; i < slices.length; i += 1) {
      const slice = slices[i];
      if (slice.start <= runEnd + 1) {
        runEnd = Math.max(runEnd, slice.end);
      } else {
        keep();
        runStart = slice.start;
        runEnd = slice.end;
      }
    }
    keep();
  }

  const streakCourses: string[] = [];
  if (longestStreak > 0) {
    const slices = daySlices.get(streakWeek * DAY_STRIDE + (streakWeekday ?? 0)) ?? [];
    for (let p = streakStartPeriod; p <= streakEndPeriod; p += 1) {
      const hit = slices.find((slice) => slice.start <= p && p <= slice.end);
      streakCourses.push(hit ? hit.name : '');
    }
  }

  return {
    totalSessions,
    busiestWeek,
    busiestWeekCount,
    busiestWeekDays,
    earlyCount,
    topRoom: rooms[0]?.name ?? '',
    topRoomCount: rooms[0]?.count ?? 0,
    longestStreak,
    streakWeekday,
    totalWeeksWithClass,
    periodCounts,
    weekCounts,
    earlyWeeks: [...earlyWeekSet].sort((a, b) => a - b),
    earlyWeekdays,
    rooms,
    avgPerWeek: totalWeeks > 0 ? Math.round(totalSessions / totalWeeks) : 0,
    lightestWeek,
    lightestWeekCount,
    streakWeek,
    streakStartPeriod,
    streakEndPeriod,
    streakCourses,
  };
}
