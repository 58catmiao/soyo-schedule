import { COURSE_FIELDS, AppData, Course, CourseField, Exam, Semester, Term, Todo } from './types';
import { formatWeeks, parseISODate, toISODate, weekOfDate } from './schedule';

export const FILE_LIMIT = 1_500_000;
const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

export function validDate(date: unknown): date is string {
  return typeof date === 'string' && /^\d{4}-\d\d-\d\d$/.test(date)
    && toISODate(parseISODate(date)) === date;
}

export function validExam(x: Exam): boolean {
  return !!x && !!x.id && typeof x.id === 'string' && typeof x.name === 'string' && !!x.name.trim()
    && validDate(x.date) && typeof x.time === 'string' && timePattern.test(x.time) && typeof x.room === 'string';
}

function check(condition: unknown): asserts condition {
  if (!condition) throw new Error('课表数据不完整或格式不支持');
}

function unique(items: { id: string }[]) {
  check(Array.isArray(items) && items.every((x) => x && typeof x.id === 'string' && x.id));
  check(new Set(items.map((x) => x.id)).size === items.length);
}

function checkTerm({ semester: s, courses, exams }: Term) {
  check(s && typeof s.name === 'string' && validDate(s.startDate) && parseISODate(s.startDate).getDay() === 1);
  check(Number.isInteger(s.totalWeeks) && s.totalWeeks > 0 && s.totalWeeks <= 30);
  check(Array.isArray(s.periods) && s.periods.length && s.periods.length <= 30);
  s.periods.forEach((p, i) => {
    check(p.period === i + 1 && timePattern.test(p.start) && timePattern.test(p.end) && p.start < p.end);
    if (i) check(s.periods[i - 1].end <= p.start);
  });
  unique(courses);
  for (const c of courses) {
    check(typeof c.name === 'string' && c.name.trim() && typeof c.color === 'string' && c.color);
    check(Number.isInteger(c.weekday) && c.weekday >= 1 && c.weekday <= 7);
    check(Number.isInteger(c.periodStart) && Number.isInteger(c.periodEnd)
      && c.periodStart > 0 && c.periodStart <= c.periodEnd && c.periodEnd <= s.periods.length);
    // 缩短学期后仍保留高周次，允许以后加回来。
    check(Array.isArray(c.weeks) && c.weeks.length && c.weeks.every((w) => Number.isInteger(w) && w >= 1 && w <= 40));
    check([c.teacher, c.location, c.bring, c.note].every((v) => v === undefined || typeof v === 'string'));
    if (c.edited !== undefined) check(Array.isArray(c.edited) && c.edited.every((k) => COURSE_FIELDS.includes(k)));
    if (c.byWeek !== undefined) {
      check(c.byWeek && typeof c.byWeek === 'object' && !Array.isArray(c.byWeek));
      for (const [week, fields] of Object.entries(c.byWeek)) {
        check(/^(?:[1-9]|[12]\d|30)$/.test(week) && fields && typeof fields === 'object');
        check(Object.entries(fields).every(([k, v]) => (k === 'teacher' || k === 'location') && typeof v === 'string'));
      }
    }
  }
  if (exams !== undefined) {
    unique(exams);
    check(exams.every(validExam));
  }
}

export function parseData(raw: string): AppData {
  const data: AppData = JSON.parse(raw);
  checkTerm(data);
  if (data.previous !== undefined) checkTerm(data.previous);
  if (data.history !== undefined) {
    check(Array.isArray(data.history));
    data.history.forEach(checkTerm);
  }
  const todos = data.todos ?? [];
  unique(todos);
  check(todos.every((t) => typeof t.title === 'string' && validDate(t.date)
    && typeof t.done === 'boolean' && (t.note === undefined || typeof t.note === 'string')));
  return { ...data, todos };
}

export function termOf({ semester, courses, exams }: Term): Term {
  return { semester, courses, exams };
}

export function exportLibrary(data: AppData): string {
  return JSON.stringify({
    format: 'soyo/1', ...termOf(data), history: data.history?.map(termOf), todos: data.todos,
  });
}

export function readLibrary(raw: string): AppData {
  check(raw.length <= FILE_LIMIT);
  const parsed = parseData(raw);
  check('format' in parsed && parsed.format === 'soyo/1');
  return { ...termOf(parsed), history: parsed.history?.map(termOf), todos: parsed.todos };
}

/** 课表和上一版同一笔写入，避免只有新课表写入成功。按日期存的待办跨学期共享。 */
export function switchTerm(data: AppData, target: Term): AppData {
  const old = termOf(data);
  const changed = old.semester.startDate !== target.semester.startDate;
  const replaced = data.history?.find((t) => t.semester.startDate === target.semester.startDate);
  const history = (data.history ?? []).filter((t) => t.semester.startDate !== target.semester.startDate);
  const nonEmpty = old.courses.length || old.exams?.length;
  if (changed && (nonEmpty || old.semester.name !== '本学期')) {
    const index = history.findIndex((t) => t.semester.startDate === old.semester.startDate);
    if (index >= 0) history.splice(index, 1);
    history.unshift(old);
  }
  return {
    ...data, ...termOf(target), history,
    // 普通学期切换已有历史记录可回退，不占用上一次清空或替换的备份。
    previous: changed
      ? (replaced && replaced !== target ? replaced : data.previous)
      : (nonEmpty ? old : data.previous),
  };
}

export function importLibrary(data: AppData, file: AppData): AppData {
  const next = switchTerm(data, file);
  const byDate = new Map((file.history ?? []).map((t) => [t.semester.startDate, t]));
  for (const t of next.history ?? []) byDate.set(t.semester.startDate, t);
  byDate.delete(next.semester.startDate);
  const todos = new Map<string, Todo>((data.todos ?? []).map((t) => [t.id, t]));
  for (const t of file.todos ?? []) if (!todos.has(t.id)) todos.set(t.id, t);
  return { ...next, history: [...byDate.values()], todos: [...todos.values()] };
}

function applyFields(remote: Course, local: Course, keys: CourseField[]): Course {
  const fields = Object.fromEntries(keys.map((key) => [key, local[key]]));
  const result: Course = { ...remote, ...fields, edited: keys };
  if (remote.byWeek) {
    const byWeek: Course['byWeek'] = {};
    for (const [w, values] of Object.entries(remote.byWeek)) {
      const keep = { ...values };
      if (keys.includes('location')) delete keep.location;
      if (keys.includes('teacher')) delete keep.teacher;
      if (Object.keys(keep).length) byWeek[Number(w)] = keep;
    }
    result.byWeek = Object.keys(byWeek).length ? byWeek : undefined;
  }
  return result;
}

export function editCourse(before: Course, after: Course): Course {
  const changed = COURSE_FIELDS.filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]));
  if (changed.some((k) => k === 'periodStart' || k === 'periodEnd')) changed.push('periodStart', 'periodEnd');
  return applyFields(before, after, [...new Set([...(before.edited ?? []), ...changed])]);
}

function sameCourse(a: Course, b: Course) {
  const code = (c: Course) => c.id.replace(/-\d+-\d+-\d+$/, '');
  return a.id === b.id || code(a) === code(b) || a.name === b.name;
}

export function mergeImport(original: Term, incoming: Term, preserve: boolean): Term {
  const sameTerm = original.semester.startDate === incoming.semester.startDate;
  if (!sameTerm) return termOf(incoming);
  const base = { ...termOf(incoming), exams: original.exams };
  if (!preserve) return base;
  const old = new Map(original.courses.map((c) => [c.id, c]));
  const ids = new Set(incoming.courses.map((c) => c.id));
  const courses = incoming.courses.map((c) => {
    let prior = old.get(c.id);
    if (!prior) {
      const candidates = [...old.values()].filter((o) => o.id.startsWith('web-') && !ids.has(o.id) && sameCourse(c, o));
      if (candidates.length === 1 && incoming.courses.filter((o) => sameCourse(c, o)).length === 1) prior = candidates[0];
    }
    if (!prior) return c;
    old.delete(prior.id);
    return applyFields({ ...c, color: prior.color }, prior, prior.edited ?? []);
  });
  for (const c of old.values()) if (!c.id.startsWith('web-') || c.edited?.length) courses.push(c);
  const totalWeeks = Math.max(base.semester.totalWeeks, original.semester.totalWeeks);
  return { ...base, semester: { ...base.semester, totalWeeks }, courses };
}

function slot(c: Course) {
  return '周' + ' 一二三四五六日'[c.weekday] + ' ' + c.periodStart + '–' + c.periodEnd + ' 节';
}
function describe(c: Course) {
  const rooms = new Map<string, number[]>();
  for (const w of c.weeks) {
    const key = [c.byWeek?.[w]?.location ?? c.location, c.byWeek?.[w]?.teacher ?? c.teacher].filter(Boolean).join(' · ');
    rooms.set(key, [...(rooms.get(key) ?? []), w]);
  }
  const details = [...rooms].map(([room, weeks]) => [formatWeeks(weeks) + ' 周', room].filter(Boolean).join(' · '));
  return [c.name, slot(c), ...details].join(' · ');
}

export type Change = { kind: '新增' | '取消' | '调课' | '换教室' | '更新'; text: string };
export function changes(before: Term, after: Term): Change[] {
  const result: Change[] = [];
  const old = new Map(before.courses.map((c) => [c.id, c]));
  const ids = new Set(after.courses.map((c) => c.id));
  for (const c of after.courses) {
    const match = old.get(c.id) ?? [...old.values()].find((x) => !ids.has(x.id) && sameCourse(c, x));
    if (!match) {
      result.push({ kind: '新增', text: describe(c) });
      continue;
    }
    old.delete(match.id);
    if (slot(match) !== slot(c) || formatWeeks(match.weeks) !== formatWeeks(c.weeks)) {
      result.push({ kind: '调课', text: describe(match) + ' → ' + describe(c) });
    }
    const rooms = new Map<string, number[]>();
    let teachersChanged = false;
    for (const w of c.weeks) {
      if (!match.weeks.includes(w)) continue;
      const room = (x: Course) => (x.byWeek?.[w]?.location ?? x.location) || '未定';
      const teacher = (x: Course) => x.byWeek?.[w]?.teacher ?? x.teacher;
      if (teacher(match) !== teacher(c)) teachersChanged = true;
      if (room(match) === room(c)) continue;
      const key = room(match) + ' → ' + room(c);
      rooms.set(key, [...(rooms.get(key) ?? []), w]);
    }
    for (const [room, weeks] of rooms) {
      result.push({ kind: '换教室', text: c.name + ' · 第 ' + formatWeeks(weeks) + ' 周 · ' + room });
    }
    if (teachersChanged || c.name !== match.name) {
      result.push({ kind: '更新', text: [match.name, match.teacher].filter(Boolean).join(' · ') + ' → ' + [c.name, c.teacher].filter(Boolean).join(' · ') });
    }
  }
  for (const c of old.values()) result.push({ kind: '取消', text: describe(c) });
  return result;
}

export function weekFor(semester: Semester, now: Date) {
  return Math.min(semester.totalWeeks, Math.max(1, weekOfDate(now, semester)));
}
