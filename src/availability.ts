import { Term } from './types';
import { coursesInWeek, dateOf, toISODate } from './schedule';

// 使用本校作息节次，每天一个位图。没有学期、课程、用户或设备标识。
export function busyCode(term: Term, week: number): string {
  const days = Array<number>(7).fill(0);
  for (const c of coursesInWeek(term.courses, week)) {
    for (let p = c.periodStart; p <= c.periodEnd; p++) days[c.weekday - 1] |= 1 << (p - 1);
  }
  return ['soyo1', toISODate(dateOf(week, 1, term.semester)), term.semester.periods.length,
    ...days.map((bits) => bits.toString(36))].join('.');
}

export function commonFree(term: Term, week: number, input: string) {
  const own = busyCode(term, week);
  const parts = own.split('.');
  const size = term.semester.periods.length;
  const days = Array<number>(7).fill(0);
  const codes = input.trim() ? input.trim().split(/\s+/) : [];
  for (const code of [own, ...codes]) {
    const [version, date, count, ...masks] = code.split('.');
    if (version !== parts[0] || masks.length !== 7) throw new Error('请粘贴完整的 soyo 忙闲码');
    if (date !== parts[1]) throw new Error('日期不一致，请使用同一周的忙闲码');
    if (count !== String(size)) throw new Error('双方每天的节次数不同');
    masks.forEach((mask, i) => {
      const n = parseInt(mask, 36);
      if (!/^[0-9a-z]+$/.test(mask) || n.toString(36) !== mask || !Number.isSafeInteger(n) || n >= 2 ** size) {
        throw new Error('忙闲码格式有误');
      }
      days[i] |= n;
    });
  }
  return days.map((bits) => {
    const free: string[] = [];
    for (let i = 0; i < size; i++) {
      if (bits & (1 << i)) continue;
      const from = i + 1;
      while (i + 1 < size && !(bits & (1 << (i + 1)))) i++;
      free.push(from === i + 1 ? String(from) : from + '–' + (i + 1));
    }
    return free;
  });
}
