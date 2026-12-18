import type { Semester } from './types';
import { weekOfDate } from './schedule';

export type Scene = 'spring' | 'summer' | 'autumn' | 'winter' | 'newyear' | 'midautumn';
export type TermPhase = 'start' | 'mid' | 'final';
interface Skin {
  scene: Scene;
  phase: TermPhase | null;
}

// 农历八月十五的公历月、日，避免依赖手机内置农历。查对 https://www.hko.gov.hk/en/gts/time/conversion.htm
const MID_AUTUMN: Partial<Record<number, [number, number]>> = {
  2024: [9, 17], 2025: [10, 6], 2026: [9, 25], 2027: [9, 15], 2028: [10, 3],
  2029: [9, 22], 2030: [9, 12], 2031: [10, 1], 2032: [9, 19], 2033: [9, 8],
  2034: [9, 27], 2035: [9, 16], 2036: [10, 4], 2037: [9, 24], 2038: [9, 13],
  2039: [10, 2], 2040: [9, 20],
};

function sceneFor(date: Date): Scene {
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();
  if ((month === 12 && day >= 24) || (month === 1 && day <= 3)) return 'newyear';

  const festival = MID_AUTUMN[year];
  if (festival) {
    // 把本地年月日按同一零点比较，覆盖节日前后两个完整自然日，包括跨月和夏令时。
    const delta = Date.UTC(year, month - 1, day) - Date.UTC(year, festival[0] - 1, festival[1]);
    if (Math.abs(delta) <= 86_400_000) return 'midautumn';
  }
  if (month >= 3 && month <= 5) return 'spring';
  if (month >= 6 && month <= 8) return 'summer';
  if (month >= 9 && month <= 11) return 'autumn';
  return 'winter';
}

/** 按今天选景，翻周不换景。学期图案叠加在当季画面上，假期和节日不叠加。 */
export function skinFor(date: Date, semester?: Semester): Skin {
  const scene = sceneFor(date);
  if (!semester || scene === 'newyear' || scene === 'midautumn') return { scene, phase: null };
  const week = weekOfDate(date, semester);
  if (week < 1 || week > semester.totalWeeks) return { scene, phase: null };
  if (week >= semester.totalWeeks - 2) return { scene, phase: 'final' };
  return { scene, phase: week <= 3 ? 'start' : 'mid' };
}
