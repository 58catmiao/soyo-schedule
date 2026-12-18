import { Course, Exam, Semester } from './types';
import { addDays, atTime, formatTime, parseISODate, sessionsOnDate, toISODate, upcomingSessions } from './schedule';
import { emWidth, shortRoom } from './courseText';

/** 一条待发提醒：把「哪门课、什么时候、提前多久」算成确定的触发时刻 */
export interface Reminder {
  courseId: string;
  title: string;
  body: string;
  /** 通知应该响的时刻 */
  fireAt: Date;
  /** 这节课真正的开始时刻 */
  startsAt: Date;
}

export interface ReminderOptions {
  /** 提前多少分钟提醒 */
  leadMinutes: number;
  /** 往后排多少天 */
  days: number;
  /** 最多排多少条 */
  maxCount: number;
  /**
   * 接在正文后面的天气一句话（「今天 4–11℃，小雨，记得带伞」）。
   * 天气是按天算的，同一天排出来的每条提醒都带同一句；拿不到天气就不加。
   */
  weatherLine?: string;
  evening?: boolean;
  exams?: Exam[];
}

/**
 * 默认只排 7 天、最多 60 条。
 *
 * 这不是随手取的数：iOS 的待发本地通知硬上限是 64 条，超出的会被系统丢掉。
 * 所以策略是「排近的」，每次打开 App 都重新排一遍，滚动的近端永远准。
 * Android 没有这个硬上限，但排太多也会拖慢系统，跟着同一个策略走更省心。
 */
export const DEFAULT_REMINDER_OPTIONS: ReminderOptions = {
  leadMinutes: 15,
  days: 7,
  maxCount: 60,
};

/**
 * App 里真正用来排期的口径：窗口放宽到 21 天。
 *
 * 章节里「打开 App 才滚排」是个已知短板——以前窗口 7 天，超过一周没打开
 * soyo 提醒就断档。21 天配合最多 60 条（20 节课/周时约覆盖 3 周），
 * 断档风险小得多，而且不增加任何后台任务。
 */
export const RESCHEDULE_OPTIONS: ReminderOptions = {
  ...DEFAULT_REMINDER_OPTIONS,
  days: 21,
};

/** 常用提前量（只是快捷按钮，真正存的是用户自己填的分钟数） */
export const LEAD_CHOICES = [5, 10, 15, 30, 60];

/**
 * 横幅标题的宽度预算（汉字宽为单位）。
 * 系统横幅一行大约放得下 20 个半角字符，这里留足余量：小屏、系统字体调大时也不会被截。
 */
export const NOTIFY_TITLE_BUDGET = 12;

export interface NotifyText {
  title: string;
  body: string;
}

/**
 * 通知横幅的两行字。
 *
 * 横幅的行数和字号都是系统定的，App 改不了，能决定的只有「放什么字」：
 * 标题一行、正文一行，多出来的直接变成省略号。所以这里按宽度预算装字——
 * 课名 + 教室装得下就同排；装不下就把教室让到正文，让省略号只作用在课名上
 * （课名截一半，总比「完全不知道在哪上课」强）。
 * 教室一律先过 shortRoom：教务导出的「主校区 教一201」原样塞进去必然被截掉一半。
 */
export function notifyText(course: Pick<Course, 'name' | 'location'>, body: string): NotifyText {
  const name = course.name.trim();
  const room = shortRoom(course.location);
  const rest = body.trim();
  if (!room) return { title: name, body: rest };
  const joined = `${name}·${room}`;
  if (emWidth(joined) <= NOTIFY_TITLE_BUDGET) return { title: joined, body: rest };
  // 课名太长：教室挪到正文，标题只留课名
  return { title: name, body: room };
}

/** 提前量的上限：再大就没意义了（课与课之间没那么久） */
export const MAX_LEAD_MINUTES = 240;

/** 把任意输入收进 0..MAX 的整数；不是数字就退回默认 15。 */
export function clampLead(minutes: number): number {
  if (!Number.isFinite(minutes)) return DEFAULT_REMINDER_OPTIONS.leadMinutes;
  return Math.min(MAX_LEAD_MINUTES, Math.max(0, Math.round(minutes)));
}

export function describeLead(minutes: number): string {
  if (minutes <= 0) return '上课时';
  if (minutes < 60) return `提前 ${minutes} 分钟`;
  const hours = minutes / 60;
  return Number.isInteger(hours) ? `提前 ${hours} 小时` : `提前 ${minutes} 分钟`;
}

export type ReminderStatusPermission = 'granted' | 'denied' | 'unsupported' | 'unknown';

export interface ReminderStatusInput {
  /** 当前平台有没有通知通道（网页版没有） */
  supported: boolean;
  permission: ReminderStatusPermission;
  enabled: boolean;
  leadMinutes: number;
  /** 系统里实际排上的条数；null 表示还没算出来 */
  scheduledCount: number | null;
}

/**
 * 提醒卡上那行状态文案。
 *
 * 抽成纯函数有两个原因：一是网页版和原生要念同一句话；
 * 二是「几天内没有课」这个天数必须跟着排期窗口走——以前这里写死 7 天，
 * 而实际排期窗口早就放宽到 21 天，两个数字各自跑偏，用户看到的和系统做的是两回事。
 */
export function reminderStatusText(input: ReminderStatusInput): string {
  if (!input.supported) return '网页版无法接收通知，安装到手机后可用。';
  if (input.permission === 'denied') return '系统通知权限被拒，请前往设置允许。';
  if (!input.enabled) return `开启后每节课${describeLead(input.leadMinutes)}提醒。`;
  if (input.scheduledCount === null) return '正在排期…';
  if (input.scheduledCount === 0) return `近 ${RESCHEDULE_OPTIONS.days} 天无待提醒课程。`;
  return `已排 ${input.scheduledCount} 条 · 打开 App 时自动重排。`;
}

/**
 * 把课表算成一串「确定时刻」的提醒。
 *
 * 只排真实存在的课次（会跳过单双周、跳周、已经开始的课），
 * 不排抽象的「每周三固定」——因为调休、停课一改就对不上了。
 */
export function buildReminders(
  courses: Course[],
  semester: Semester,
  now: Date,
  options: ReminderOptions = DEFAULT_REMINDER_OPTIONS
): Reminder[] {
  const leadMs = Math.max(0, options.leadMinutes) * 60_000;
  const sessions = upcomingSessions(courses, semester, now, options.days);
  const out: Reminder[] = [];

  for (const session of sessions) {
    const fireAt = new Date(session.startsAt.getTime() - leadMs);
    // 提醒点已经过去（比如 8:50 才打开 App，而 8:45 就该提醒了）→ 不再补发
    if (fireAt.getTime() <= now.getTime()) continue;

    const { course } = session;
    // 通知横幅就两行：标题「课名·教室」，正文留给天气（带 emoji，一眼看出下不下雨）；
    // 拿不到天气就退回上课时刻。两行都按宽度预算装字，别让系统把后半截省略掉。
    const text = notifyText(
      course,
      (toISODate(session.date) === toISODate(now) && options.weatherLine?.trim()) || `${formatTime(session.startsAt)} 上课`
    );

    out.push({
      courseId: course.id,
      title: text.title,
      body: text.body,
      fireAt,
      startsAt: session.startsAt,
    });
  }

  for (const exam of options.exams ?? []) {
    const startsAt = atTime(parseISODate(exam.date), exam.time);
    const fireAt = new Date(startsAt.getTime() - leadMs);
    if (fireAt <= now || startsAt > addDays(now, options.days)) continue;
    out.push({
      courseId: 'exam:' + exam.id, title: '考试 · ' + exam.name,
      body: [exam.time, exam.room, '带好证件和文具'].filter(Boolean).join(' · '),
      startsAt, fireAt,
    });
  }

  if (options.evening) {
    for (let offset = 1; offset <= options.days; offset++) {
      const tomorrow = addDays(now, offset);
      const fireAt = atTime(addDays(tomorrow, -1), '21:00');
      if (fireAt <= now) continue;
      const day = sessionsOnDate(courses, semester, tomorrow);
      const tests = options.exams?.filter((x) => x.date === toISODate(tomorrow)) ?? [];
      if (!day.length && !tests.length) continue;
      const items = new Set(day.map((x) => x.course.bring).filter(Boolean));
      if (tests.length) items.add('证件和文具');
      const first = day[0];
      const summary = [
        ...tests.map((x) => x.time + ' ' + x.name + '考试 ' + x.room),
        first && [first.start, first.course.name, shortRoom(first.course.location)].filter(Boolean).join(' '),
        items.size ? '带上' + [...items].join('、') : '',
      ].filter(Boolean);
      out.push({
        courseId: 'evening:' + toISODate(tomorrow),
        title: '明天 · ' + [day.length && day.length + ' 堂课', tests.length && tests.length + ' 场考试'].filter(Boolean).join(' · '),
        body: summary.join(' · '), fireAt, startsAt: fireAt,
      });
    }
  }
  out.sort((a, b) => a.fireAt.getTime() - b.fireAt.getTime());
  return out.slice(0, Math.max(0, options.maxCount));
}

/**
 * 排期指纹：内容一样就不必重新排。
 * 除了「课程 id + 触发时刻」，还要带上标题和正文——
 * 改了课名或地点时提醒文案要跟着变，只认 id 会一直发旧文案。
 */
export function reminderSignature(reminders: Reminder[]): string {
  return reminders
    .map((r) => `${r.courseId}@${r.fireAt.getTime()}@${r.title}@${r.body}`)
    .join('|');
}
