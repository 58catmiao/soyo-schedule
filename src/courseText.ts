/**
 * 课块里的那几行小字。
 *
 * 课表的列宽只有四十来像素，教务系统导出的地点是「主校区 材_406」这种带校区、
 * 带下划线的长串，老师名也可能挂着括号说明。这些原文都适合详情页，塞进格子里
 * 只会被裁掉一半，所以在这里压短：地点优先取带门牌的那一段，老师去掉括号。
 *
 * 这一层是纯函数，`scripts/verify-coursetext.js` 直接拿它跑样例。
 */

/** 课块字号：和 TimetableGrid 的 blockName / blockMeta（theme 的 t.micro）一致 */
export const BLOCK_FONT = 11;
/** 课块里课程名的行高：和 TimetableGrid 的样式必须一致 */
export const NAME_LINE = 12.5;
/** 地点 / 老师的行高 */
export const META_LINE = 12.5;
/** 课名默认字距：11px 的汉字收一点，一行才排得下四个字 */
export const NAME_TRACK = -0.2;
/** 半格宽（和另一门课并排）时字距再收窄：24px 的格子里刚好两个汉字 */
export const NAME_TRACK_NARROW = -0.4;
/**
 * 课块除去文字的高度：上下各留 1 的空隙 2 + 上下描边 2 + 上下内边距 4。
 * 一格课块 58 - 8 = 50，正好放 4 行 12.5（两行课名 + 两行地点老师都不溢出）。
 */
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
  /**
   * 课块里文字能用的横向宽度（px，已扣掉描边和左右内边距）。
   * 传了才按门牌宽度取舍：放不下「南2-404」就整条不显示，不在格子里留半截门牌。
   */
  width?: number;
  /** 字号：和 TimetableGrid 的 blockMeta 一致，默认 BLOCK_FONT */
  fontSize?: number;
  /** 系统字体缩放（useWindowDimensions().fontScale）：字被放大后一行塞下的字变少 */
  scale?: number;
  /** 半格宽（和另一门课并排）：地点和老师不画，高度全给课程名 */
  narrow?: boolean;
}

/**
 * 按课块的高度分文字：地点和老师必定完整各占一行，课程名吃剩下的空间。
 * 连上两节以上的课块自然多出几行给课程名，一节的小块也能放下三样。
 */
export function planBlockText({
  span,
  cellH,
  location,
  teacher,
  width,
  fontSize = BLOCK_FONT,
  scale = 1,
  narrow = false,
}: BlockTextInput): BlockText {
  const room = shortRoom(location);
  const who = shortTeacher(teacher);
  // 门牌是数字串，裁掉一半就成了错的教室号；整条放不下时宁可不显示地点
  const roomShown =
    !narrow && width !== undefined && emWidth(room) * fontSize * scale + 1 > width ? '' : room;
  const innerH = Math.max(0, Math.max(1, span) * cellH - BLOCK_CHROME);
  const metaCount = narrow ? 0 : (roomShown ? 1 : 0) + (who ? 1 : 0);
  const nameSpace = innerH - metaCount * META_LINE;
  // 行数多给半行的容差：小数行高算下来差 0.2 像素不该白丢一行
  const nameLines = Math.max(1, Math.min(4, Math.floor(nameSpace / NAME_LINE + 0.35)));
  return { nameLines, room: roomShown, teacher: who };
}

/** 全角标点也按一个汉字宽算：括号、句读在 CJK 字体里都是全宽 */
function isWide(ch: string): boolean {
  return /[\u2E80-\u9FFF\u3000-\u303F\uFF00-\uFFEF\u2026]/.test(ch);
}

/** 单个字符的步进：汉字整宽，数字字母按 0.58 宽（和 emWidth 同一套估法），再加字距 */
function advance(ch: string, font: number, track: number): number {
  return (isWide(ch) ? font : font * 0.58) + track;
}

interface Unit {
  text: string;
  width: number;
}

/** 切成不可再拆的单位：连续字母数字当一个词（别把 Python 拆成 Py/th/on），其余单字 */
function nameUnits(text: string, font: number, track: number): Unit[] {
  const units: Unit[] = [];
  let word = '';
  const flushWord = () => {
    if (!word) return;
    let width = 0;
    for (const ch of word) width += advance(ch, font, track);
    units.push({ text: word, width });
    word = '';
  };
  for (const ch of text) {
    if (/[A-Za-z0-9]/.test(ch)) {
      word += ch;
    } else {
      flushWord();
      units.push({ text: ch, width: advance(ch, font, track) });
    }
  }
  flushWord();
  return units;
}

/** 贪心折行，行数不设上限：调用方拿行数判断「排不排得进 N 行」 */
function wrapUnits(units: Unit[], width: number): string[] {
  const lines: string[] = [];
  let line = '';
  let used = 0;
  units.forEach((unit) => {
    if (line && used + unit.width > width) {
      lines.push(line);
      line = '';
      used = 0;
    }
    line += unit.text;
    used += unit.width;
  });
  if (line) lines.push(line);
  return lines;
}

const PUNCT = /[，。、；：？！…（）()【】《》,.;:?!·—]/;

/**
 * 末行只剩一个字或一组标点：看着像被字数挤下去的。
 * 「马克思主义基本原理」末行一个「理」，「大学体育（羽毛球）」末行只剩「）」都是这种，
 * 宁可少显示一点也别留这种孤字。
 */
function isOrphanTail(lines: string[]): boolean {
  if (lines.length < 2) return false;
  const tail = Array.from(lines[lines.length - 1]);
  return tail.length < 2 || tail.every((ch) => PUNCT.test(ch));
}

/** 截断点落进半个括号里时，把开括号连同后面一起丢掉，别留「大学体育（羽」 */
function cutOpenParen(text: string): string {
  let depth = 0;
  let openAt = -1;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '（' || ch === '(') {
      if (depth === 0) openAt = i;
      depth += 1;
    } else if (ch === '）' || ch === ')') {
      depth = Math.max(0, depth - 1);
    }
  }
  return depth > 0 && openAt >= 0 ? text.slice(0, openAt) : text;
}

/**
 * 填满能排下的行再补「…」。
 *
 * 塞最后一行时就把省略号的位置留出来，否则「…」会被挤到下一行、再被 numberOfLines 裁掉；
 * 截断点落在括号里就退到开括号之前，避免出现半截括号。
 */
function truncateName(
  text: string,
  width: number,
  maxLines: number,
  font: number,
  track: number
): string {
  const units = nameUnits(text, font, track);
  const ellipsis = advance('…', font, track);
  const lines: string[] = [''];
  let used = 0;
  for (const unit of units) {
    const lastLine = lines.length === maxLines;
    const overflow = used + unit.width + (lastLine ? ellipsis : 0) > width;
    if (overflow && lines[lines.length - 1]) {
      if (lastLine) break;
      lines.push('');
      used = 0;
    }
    lines[lines.length - 1] += unit.text;
    used += unit.width;
  }
  const kept = cutOpenParen(lines.filter(Boolean).join(''))
    .trimEnd()
    .replace(/[，。、；：·—\s]+$/, '');
  return kept ? `${kept}…` : `${Array.from(text)[0] ?? ''}…`;
}

export interface FitNameInput {
  name: string;
  /** 课名可用宽度（px）：课块宽减去描边和左右内边距 */
  width: number;
  /** 最多排几行：来自 planBlockText().nameLines */
  lines: number;
  /** 字号，默认 BLOCK_FONT；调用方传 theme 的 t.micro */
  fontSize?: number;
  /** 字距，默认 NAME_TRACK；半格宽传 NAME_TRACK_NARROW */
  letterSpacing?: number;
  /** 系统字体缩放：字放大后一行能塞下的字变少 */
  scale?: number;
}

/**
 * 把课程名裁成「排得下、末行不孤」的样子。
 *
 * 教务的课名动辄八九个字，课块一行只排得下四个字，直接交给 numberOfLines 换行的结果是
 * 末行只剩「理」，或者「大学体育（羽毛球）」被折成「大学体育 / （羽毛球 / ）」。
 * 这里先按宽度折一遍：整名排得下就原样返回（截断会把内容真的丢掉 —— 早先四行放得下
 * 「高等数学（上）」也被裁成「高等学…」，课表反而更难读）；真的排不下才先整体丢掉末尾的
 * 括号说明、再截断补「…」。排得下但末行只是一个字的，两行的均分重排，多行的能省括号就省。
 */
export function fitName({
  name,
  width,
  lines,
  fontSize = BLOCK_FONT,
  letterSpacing = NAME_TRACK,
  scale = 1,
}: FitNameInput): string {
  const text = name.trim();
  if (!text || width <= 0) return text;
  const font = fontSize * scale;
  const maxLines = Math.max(1, Math.floor(lines));
  const units = nameUnits(text, font, letterSpacing);
  const full = wrapUnits(units, width);

  // 括号说明整体省略：「大学体育（羽毛球）」在四字一行里只会把末行留成一个「）」
  const base = text.replace(/[（(][^）)]*[）)]$/, '').trim();
  const hasParen = Boolean(base) && base !== text;

  if (full.length > maxLines) {
    if (hasParen) {
      const baseLines = wrapUnits(nameUnits(base, font, letterSpacing), width);
      if (baseLines.length <= maxLines) return base;
    }
    return truncateName(hasParen ? base : text, width, maxLines, font, letterSpacing);
  }

  if (isOrphanTail(full)) {
    // 末行是「）」这类标点：括号整段省掉，比留一行标点好看
    const tail = Array.from(full[full.length - 1]);
    if (hasParen && tail.every((ch) => PUNCT.test(ch))) return base;
    // 末行只有一个字、又只有两行：按字数均分重排（「材料力学习」→「材料力\n学习」）
    if (full.length === 2) {
      const cut = Math.ceil(units.length / 2);
      const head = units.slice(0, cut).map((unit) => unit.text).join('');
      const rest = units.slice(cut).map((unit) => unit.text).join('');
      if (head && rest) return `${head}\n${rest}`;
    }
  }

  return text;
}
