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
 * - 连堂 = 同一个（周, 星期几）里节次首尾相接、且相邻两节的时间间隔不超过 30 分钟的最长一段，
 *   长度按节数算；两门课只要节次接得上（1-2 节接 3-4 节）也算一段。
 *   时间这一条是必须的：作息表里 4→5 节隔着午休（11:50–14:00），只看节次相邻的话，
 *   周一 1–8 节会被算成「一口气 8 节」，而实际中间断了两小时。
 * - 平均每周课时按「有课的周数」除，和「最轻的一周」用同一个分母；
 *   拿总周数（含没课的空周）去摊，平均会被空周稀释，两句话并读就对不上。
 */
import { Course, PeriodSlot, Semester, Weekday } from './types';
import { coursesInWeek, periodSlot } from './schedule';
import { shortRoom } from './courseText';

export interface RoomStat {
  name: string;
  count: number;
}

export interface RecapStats {
  /** 整学期的计划课时（第 1..总周数 内所有周）；学期没结束时它是「排了多少」而不是「已经上了多少」 */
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
  /** 连续节数（相邻两节时间间隔超过 30 分钟就断开）；一节课都没有时是 0 */
  longestStreak: number;
  streakWeekday: Weekday | null;
  totalWeeksWithClass: number;
  periodCounts: number[];
  /** 每周课时，下标 0 = 第 1 周，长度 = 总周数（设计稿那排柱子） */
  weekCounts: number[];
  heat: number[][];
  fullDays: number;
  bySubject: { name: string; count: number }[];
  /** 有早八的周（1 起，升序），早八页的点阵按它点亮 */
  earlyWeeks: number[];
  /** 早八按星期几分，下标 0 = 周一 */
  earlyWeekdays: number[];
  /** 去过最多的几个教室，最多三个 */
  rooms: RoomStat[];
  /** 平均每周课时：分母是有课的周数（和 lightestWeek 同一口径），四舍五入到整数 */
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

/**
 * 连堂里相邻两节之间允许的最大空档（分钟）。
 *
 * 课间 10 分钟、大节之间 30 分钟都还算「一口气」；4→5 节隔的是午休
 * （11:50–14:00，130 分钟），超过这条线就断开。
 */
const MAX_STREAK_GAP_MIN = 30;

/** 'HH:mm' → 当天第几分钟；缺字段或格式不对给 null，调用方按「接得上」处理 */
function minutesOf(hhmm?: string): number | null {
  if (!hhmm) return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

/** 第 prev 节下课到第 next 节上课之间隔几分钟；作息表里查不到就返回 null */
function gapBetween(periods: PeriodSlot[], prev: number, next: number): number | null {
  const end = minutesOf(periodSlot(periods, prev)?.end);
  const start = minutesOf(periodSlot(periods, next)?.start);
  if (end === null || start === null) return null;
  return start - end;
}

/**
 * 两段是不是接得上。
 *
 * 重叠的课块天然算连上；中间空了一节就断开；只有节次紧邻时才去查作息表里的时间——
 * 光看节次号会把「1–2 节吃完午饭再接 5–6 节」也算成连堂。
 * 作息表缺这两节的时间时保守地算接得上：宁可少断开一次，也别把老数据凭空拆散。
 */
function connects(periods: PeriodSlot[], prev: number, next: number): boolean {
  if (next <= prev) return true;
  if (next > prev + 1) return false;
  const gap = gapBetween(periods, prev, next);
  return gap === null || gap <= MAX_STREAK_GAP_MIN;
}

export function hasRecap(stats: RecapStats): boolean {
  return stats.totalSessions > 0;
}

export function buildRecap(semester: Semester, courses: Course[]): RecapStats {
  const totalWeeks = Math.max(0, Math.floor(semester.totalWeeks));
  const periodTotal = Math.max(0, semester.periods.length);
  const weekCounts: number[] = [];
  const subjects = new Map<string, number>();
  const heat = Array.from({ length: totalWeeks }, () => Array<number>(7).fill(0));
  let fullDays = 0;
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
      subjects.set(course.name, (subjects.get(course.name) ?? 0) + 1);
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
  let streakCourses: string[] = [];

  // 键是「周 × 8 + 星期几」，直接排出来就是时间顺序，并列时自然取靠前的一天
  for (const key of [...daySlices.keys()].sort((a, b) => a - b)) {
    const slices = daySlices.get(key) ?? [];
    if (slices.length === 0) continue;
    // 按「每一节有没有课」找连堂，而不是按课块首尾：
    // 一个课块自己也可能横跨午休（比如 1–8 节），按首尾算会把午休也算进一口气里。
    // 上限取作息表长度和课块最远一节的较大者，作息表比课还短时仍按课块算。
    const limit = slices.reduce((max, slice) => Math.max(max, slice.end), periodTotal);
    const names: string[] = Array.from({ length: limit }, () => '');
    for (const slice of slices) {
      for (let p = Math.max(1, slice.start); p <= Math.min(slice.end, limit); p += 1) {
        if (!names[p - 1]) names[p - 1] = slice.name;
      }
    }
    const occupied = names.filter(Boolean).length;
    heat[Math.floor(key / DAY_STRIDE) - 1][key % DAY_STRIDE - 1] = occupied;
    if (periodTotal && occupied >= periodTotal) fullDays++;
    const keep = (start: number, end: number) => {
      const length = end - start + 1;
      if (length <= longestStreak) return;
      longestStreak = length;
      streakWeek = Math.floor(key / DAY_STRIDE);
      streakWeekday = (key % DAY_STRIDE) as Weekday;
      streakStartPeriod = start;
      streakEndPeriod = end;
      streakCourses = names.slice(start - 1, end);
    };

    // 中间空一节、或者紧邻的两节之间空档太长（午休 130 分钟）都在这里断开
    let runStart = 0;
    for (let p = 1; p <= limit; p += 1) {
      if (!names[p - 1]) {
        if (runStart > 0) keep(runStart, p - 1);
        runStart = 0;
        continue;
      }
      if (runStart === 0) runStart = p;
      else if (!connects(semester.periods, p - 1, p)) {
        keep(runStart, p - 1);
        runStart = p;
      }
    }
    if (runStart > 0) keep(runStart, limit);
  }

  return {
    totalSessions,
    heat,
    fullDays,
    bySubject: [...subjects].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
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
    // 分母用有课的周数：和「最轻的一周」同一口径，空周不把平均摊薄
    avgPerWeek: totalWeeksWithClass > 0 ? Math.round(totalSessions / totalWeeksWithClass) : 0,
    lightestWeek,
    lightestWeekCount,
    streakWeek,
    streakStartPeriod,
    streakEndPeriod,
    streakCourses,
  };
}
