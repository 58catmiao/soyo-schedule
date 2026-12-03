/**
 * 课块里的那几行小字。
 *
 * 课表的列宽只有四十来像素，教务系统导出的地点是「主校区 材_406」这种带校区、
 * 带下划线的长串，老师名也可能挂着括号说明。这些原文都适合详情页，塞进格子里
 * 只会被裁掉一半，所以在这里压短：地点优先取带门牌的那一段，老师去掉括号。
 *
 * 这一层是纯函数，`scripts/verify-coursetext.js` 直接拿它跑样例。
 */

/** 课块里课程名的行高：和 TimetableGrid 的样式必须一致 */
export const NAME_LINE = 12.2;
/** 地点 / 老师的行高 */
export const META_LINE = 12;
/** 课块除去文字的高度：上下描边 2 + 上下内边距 6 */
export const BLOCK_CHROME = 8;

/**
 * 「主校区 材_406」→「材-406」，「图书馆 4F」→「图书馆」。
 *
 * 带数字的那一段才是能找过去的门牌；前面那段是楼名时，两个字宽够就拼一起
 * （「图书馆4F」），放不下就只留楼名——门牌被裁成「图书…」还不如说清在哪栋楼。
 * 校区名一律丢掉：一栋楼的名字比校区有用得多。
 */
export function shortRoom(raw?: string): string {
  const text = (raw ?? '').trim();
  if (!text) return '';
  const noParen = text
    .replace(/[（(][^）)]*[）)]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const parts = noParen.split(' ').filter(Boolean);
  if (parts.length === 0) return '';

  const door = parts.find((part) => /\d/.test(part));
  if (!door) {
    // 没有门牌数字时，「图书馆 A座」取楼名而不是「A座」；整段就是校区时原样留
    const named = parts.filter((part) => !/校区|分校/.test(part));
    return (named.length > 0 ? named[0] : parts[0]).replace(/_/g, '-');
  }

  const before = parts[parts.indexOf(door) - 1];
  const bareDoor = door.replace(/_/g, '-');
  if (!before || /校区|分校/.test(before) || /\d/.test(before)) return bareDoor;

  const joined = `${before}${bareDoor}`;
  return emWidth(joined) <= 3.8 ? joined : before;
}

/** 粗估一行字占几个汉字宽：汉字算 1，数字字母算 0.58（10px 下量出来的） */
export function emWidth(text: string): number {
  let width = 0;
  for (const ch of text) width += /[\u4e00-\u9fa5]/.test(ch) ? 1 : 0.58;
  return width;
}

/** 老师名：去掉括号备注和空白；名字太长（挂了两个老师）就截断，格子里放不下 */
export function shortTeacher(raw?: string): string {
  const text = (raw ?? '')
    .replace(/[（(][^）)]*[）)]/g, '')
    .replace(/\s+/g, '')
    .trim();
  if (!text) return '';
  return text.length > 4 ? `${text.slice(0, 4)}…` : text;
}

export interface BlockText {
  /** 课程名最多排几行，剩下的让地点和老师先占住 */
  nameLines: number;
  room: string;
  teacher: string;
}

export interface BlockTextInput {
  /** 这门课连上几节 */
  span: number;
  /** 一节课的格高 */
  cellH: number;
  location?: string;
  teacher?: string;
}

/**
 * 按课块的高度分文字：地点和老师必定完整各占一行，课程名吃剩下的空间。
 * 连上两节以上的课块自然多出几行给课程名，一节的小块也能放下三样。
 */
export function planBlockText({ span, cellH, location, teacher }: BlockTextInput): BlockText {
  const room = shortRoom(location);
  const who = shortTeacher(teacher);
  const innerH = Math.max(0, Math.max(1, span) * cellH - BLOCK_CHROME);
  const metaCount = (room ? 1 : 0) + (who ? 1 : 0);
  const nameSpace = innerH - metaCount * META_LINE;
  // 行数多给半行的容差：小数行高算下来差 0.2 像素不该白丢一行
  const nameLines = Math.max(1, Math.min(4, Math.floor(nameSpace / NAME_LINE + 0.35)));
  return { nameLines, room, teacher: who };
}
