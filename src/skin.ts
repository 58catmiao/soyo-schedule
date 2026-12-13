import { ImageSourcePropType } from 'react-native';
import { Semester } from './types';
import { toISODate, weekOfDate } from './schedule';

/**
 * 学期自动换肤。
 *
 * 不设手动选择：底图跟着日期和学期周次自己换，用户什么都不用做。
 * 底图是设计台烘焙好的 JPEG（照片 + 薄纱合成在一张图里）——原生端没有渐变库，
 * 也不为一个背景再装原生依赖，所以叠图这一步放在 `scripts/bake-skin-assets.py`。
 */

export type SkinKey = 'start' | 'mid' | 'final' | 'winter' | 'newyear' | 'midautumn';

export interface Skin {
  key: SkinKey;
  /** 设置页里给用户看的名字 */
  label: string;
  bg: ImageSourcePropType;
}

const SKINS: Record<SkinKey, Skin> = {
  start: { key: 'start', label: '开学', bg: require('../assets/skins/skin-start.jpg') },
  mid: { key: 'mid', label: '期中', bg: require('../assets/skins/skin-mid.jpg') },
  final: { key: 'final', label: '期末', bg: require('../assets/skins/skin-final.jpg') },
  winter: { key: 'winter', label: '冬天', bg: require('../assets/skins/skin-winter.jpg') },
  newyear: { key: 'newyear', label: '元旦', bg: require('../assets/skins/skin-newyear.jpg') },
  midautumn: { key: 'midautumn', label: '中秋', bg: require('../assets/skins/skin-midautumn.jpg') },
};

/**
 * 中秋是农历，算不出公式，只登记这几年（够用到下一个校历版本）。
 * 格式 'MM-DD'，按当天 ±1 天算节日窗口。
 */
const MID_AUTUMN: Record<number, string> = {
  2026: '09-25',
  2027: '09-15',
  2028: '10-03',
  2029: '09-22',
  2030: '09-12',
};

/** 元旦窗口：平安夜到 1 月 3 日 */
function inNewYearWindow(date: Date): boolean {
  const month = date.getMonth() + 1;
  const day = date.getDate();
  return (month === 12 && day >= 24) || (month === 1 && day <= 3);
}

function inMidAutumnWindow(date: Date): boolean {
  const entry = MID_AUTUMN[date.getFullYear()];
  if (!entry) return false;
  const [month, day] = entry.split('-').map(Number);
  const fest = new Date(date.getFullYear(), month - 1, day);
  const diff = Math.abs(date.getTime() - fest.getTime()) / 86400000;
  return diff <= 1;
}

/**
 * 今天该用哪套底图。
 *
 * 优先级：节日彩蛋 → 期末（最后三周）→ 冬天 → 期中 → 开学。
 * 期末排在冬天前面：十二月下旬既在冬天又在期末，这时候要的是暖一点的那套，
 * 但用的还是同一棵树的照片，只是薄纱换了颜色，切过去不会突然换脸。
 */
export function skinFor(date: Date, semester?: Semester): Skin {
  if (inNewYearWindow(date)) return SKINS.newyear;
  if (inMidAutumnWindow(date)) return SKINS.midautumn;

  const month = date.getMonth() + 1;
  const isWinter = month === 12 || month <= 2;
  const week = semester ? weekOfDate(date, semester) : 0;
  const totalWeeks = semester?.totalWeeks ?? 20;

  // 学期结束后 weekOfDate 照常往上数（开学 9-01、18 周的学期，1 月下旬已经数到第 21 周），
  // 少了上界就会从期末一直撑到下次开学：整个寒假停在「期末」、整个暑假停在「期中」。
  const inTerm = week > 0 && week <= totalWeeks;
  if (inTerm && week >= Math.max(1, totalWeeks - 2)) return SKINS.final;
  if (isWinter) return SKINS.winter;
  if (inTerm && week >= 4) return SKINS.mid;
  return SKINS.start;
}

/** 调试和设置页用：把「今天 → 哪套皮肤」说明白 */
export function describeSkin(skin: Skin, date: Date): string {
  return `${skin.label} · ${toISODate(date)} 起自动切换`;
}
