import { Course, Exam, Semester, Term } from './types';
import { addDays, atTime, formatTime, parseISODate, sessionsOnDate, toISODate, upcomingSessions, weekOfDate } from './schedule';

export function nextClass(courses: Course[], semester: Semester, now: Date) {
  const session = upcomingSessions(courses, semester, now, 14)[0];
  if (!session) return null;
  const active = session.startsAt <= now;
  const date = toISODate(session.date);
  const today = date === toISODate(now);
  const tomorrow = date === toISODate(addDays(now, 1));
  const remaining = Math.ceil(((active ? session.endsAt : session.startsAt).getTime() - now.getTime()) / 60000);
  const time = formatTime(session.startsAt);
  const when = today ? (active ? '正在上课' : '下一节')
    : tomorrow ? (time < '09:00' ? '明早第一节' : '明天第一节')
    : (session.date.getMonth() + 1) + ' 月 ' + session.date.getDate() + ' 日';
  const countdown = today ? remaining + ' 分钟' + (active ? '后下课' : '后上课') : time + ' 上课';
  return { ...session, when, countdown, time, today, week: weekOfDate(session.date, semester) };
}

export function timeline(term: Term, date: Date, now: Date) {
  const sessions = sessionsOnDate(term.courses, term.semester, date, now);
  let lastEnd = 0;
  return sessions.map((session) => {
    const start = session.startsAt?.getTime() ?? 0;
    const gap = lastEnd && start > lastEnd ? Math.round((start - lastEnd) / 60000) : 0;
    const overlap = !!lastEnd && start < lastEnd;
    lastEnd = Math.max(lastEnd, session.endsAt?.getTime() ?? 0);
    return { ...session, gap, overlap };
  });
}

export function examCountdown(exam: Exam, now: Date) {
  const start = atTime(parseISODate(exam.date), exam.time);
  const minutes = Math.ceil((start.getTime() - now.getTime()) / 60_000);
  if (minutes < 0) return '已开考';
  if (!minutes) return '现在开考';
  if (minutes < 60) return minutes + ' 分钟后开考';
  const days = Math.round((parseISODate(exam.date).getTime() - parseISODate(toISODate(now)).getTime()) / 86400000);
  return days === 0 ? '今天考试' : days === 1 ? '明天考试' : '距考试 ' + days + ' 天';
}

export function sortedExams(exams: Exam[]) {
  return [...exams].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}
