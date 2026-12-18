/**
 * 视觉 token —— 柔光玻璃。
 *
 * 底色随校园插画和系统外观变化，
 * 正文直接落在台上；只有**卡片、浮层、标签栏**才是毛玻璃（半透明白 + 1px 白描边 +
 * 大而淡的环境影）。彩色只剩两处：主行动色赭红 #CC4520，链接与数字用钢蓝 #2B6CB0。
 *
 * 玻璃感靠三件事一起成立：半透明的白、白色描边、以及压在底下的柔光。
 * 原生端不做真实背景模糊（那要额外的原生模块），网页端由 backdropFilter 补上。
 */
import { Platform, useColorScheme, ViewStyle } from 'react-native';

export const colors = {
  /** 启动页和不展示校园插画的界面使用的底色 */
  bg: '#EAF0F6',
  /** 实色表面：正文卡片、输入框这类不该透的东西 */
  surface: '#F7F9FC',
  /**
   * 毛玻璃：卡片、浮层、标签栏。
   *
   * 透明度不能压太低：安卓把文字块单独合成时，会把底色再刷一遍，
   * 越透这层「重复上色」越看得见（卡片里文字背后出现一圈浅色矩形）。
   * 0.94 这种量级下重复上色几乎看不出来，玻璃感靠白边 + 投影 + 网页端的真模糊撑着。
   */
  glass: 'rgba(247,249,252,0.94)',
  /** 弹层用更实一点的白，字压在弹层里最清楚 */
  glassDeep: 'rgba(251,252,254,0.97)',
  /**
   * 分隔条 / 分段栏轨道的底色。
   * 同样不能太透：安卓会把文字背后的底色再刷一遍，轨道太透就在字下面透出一块浅矩形。
   */
  track: 'rgba(238,243,249,0.95)',
  /** 毛玻璃的那道 1px 白边 */
  glassEdge: 'rgba(255,255,255,0.92)',
  /** 抬头的底色：和 bg 同色但略透，内容从下面滑过时只留下淡淡的影子 */
  veil: 'rgba(234,240,246,0.96)',
  /** 分隔线 */
  line: '#D5DEE8',
  lineStrong: '#B9C7D6',
  ink: '#10151C',
  inkSoft: '#4F5B69',
  /** 第三级文字：比 inkSoft 再轻一点，但仍守住小字 4.5:1 的对比度 */
  inkFaint: '#5E6B7A',
  /** 主行动色：只给唯一的主动作（按钮、悬浮按钮、开关），上面的字一律反白 */
  primary: '#CC4520',
  /** 主色系的文字色：压在浅色 / 主色浅染底上要用它，#CC4520 当字只有 3.7:1 */
  primaryInk: '#B33A18',
  primarySoft: '#F7E0D6',
  onPrimary: '#FFFFFF',
  /**
   * 禁用态的实色底。
   *
   * 早先用 lineStrong（#B9C7D6）配白字，实测只有 1.72:1，字基本看不见、像按钮坏了。
   * 这个灰配白字 5:1，一眼是「暂时不能按」而不是「显示错乱」。
   */
  disabled: '#63717F',
  /** 链接、图表、大字强调 */
  link: '#2B6CB0',
  linkSoft: '#DEEAF7',
  danger: '#A3210F',
  dangerSoft: '#F6E0D8',
  /** 荧光笔：暖琥珀，压在正文后面不抢黑字；两层深浅叠出笔触 */
  marker: 'rgba(244,197,106,0.55)',
  markerDeep: 'rgba(238,176,74,0.40)',

  // ↓ 兼容旧代码的别名（早期组件直接用这些名字）
  paper: '#EAF0F6',
  rule: '#D5DEE8',
  ruleStrong: '#B9C7D6',
  border: '#D5DEE8',
  borderStrong: '#B9C7D6',
  text: '#10151C',
  textSecondary: '#4F5B69',
  textTertiary: '#5E6B7A',
  accent: '#CC4520',
  accentSoft: '#F7E0D6',
  pine: '#CC4520',
  pineSoft: '#F7E0D6',
} as const;

/** 圆角：课块 10、卡片 18、弹层 22，其它一律 999（胶囊）或 0（分隔线） */
export const radius = {
  block: 10,
  card: 18,
  sheet: 22,
  pill: 999,
} as const;

/** 字号阶梯：一屏最多四档，别再多 */
export const type = {
  micro: 11,
  meta: 12.5,
  body: 14,
  bodyLg: 15,
  title: 17,
  display: 27,
} as const;

/** 阴影：低透明度、大模糊，带一点墨色，不要灰扑扑的默认阴影 */
export const shadow = {
  /** 卡片：贴地一小层 + 大范围环境影 */
  card: {
    shadowColor: '#10151C',
    shadowOpacity: 0.1,
    shadowRadius: 15,
    shadowOffset: { width: 0, height: 10 },
    elevation: 4,
  },
  /** 轻一点：列表里的小卡、提示条 */
  soft: {
    shadowColor: '#10151C',
    shadowOpacity: 0.06,
    shadowRadius: 9,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  /** 浮层：标签栏、弹层、悬浮按钮 */
  float: {
    shadowColor: '#10151C',
    shadowOpacity: 0.16,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 12 },
    elevation: 12,
  },
} as const;

/** 网页端补上真实的背景模糊；原生端是半透明白 + 白描边，靠底下的柔光成立 */
const webBlur =
  Platform.OS === 'web' ? ({ backdropFilter: 'blur(20px)' } as unknown as ViewStyle) : null;

/** 毛玻璃卡片：拿去 spread 进 StyleSheet */
export const glassCard: ViewStyle = {
  backgroundColor: colors.glass,
  borderWidth: 1,
  borderColor: colors.glassEdge,
  ...shadow.card,
  ...(webBlur ?? {}),
};

/** 毛玻璃浮层（标签栏 / 弹层） */
export const glassFloat: ViewStyle = {
  backgroundColor: colors.glassDeep,
  borderWidth: 1,
  borderColor: colors.glassEdge,
  ...shadow.float,
  ...(webBlur ?? {}),
};

/** 弹层外壳：更实的玻璃白 + 白描边 + 浮起的影，各弹层再补自己的圆角和尺寸 */
export const sheetSurface: ViewStyle = {
  backgroundColor: colors.glassDeep,
  borderWidth: 1,
  borderColor: colors.glassEdge,
  ...shadow.float,
  ...(webBlur ?? {}),
};

/** 弹层背后的压暗层：不压太黑，底下的柔光还要透出来 */
export const backdropDim: ViewStyle = {
  backgroundColor: 'rgba(16,21,28,0.32)',
};

/**
 * 抬头：内容从下面滑过时压在最上面的那条。
 * 用底色同色的薄纱而不是白，滑过去的课表只透出一层淡影，标题永远读得清；
 * 网页端同样补上真模糊。
 */
export const glassHeader: ViewStyle = {
  backgroundColor: colors.veil,
  ...(webBlur ?? {}),
};

/**
 * 课块的淡色放在浅底上只有一点点影子，细色条得压深、提饱和才立得住。
 * 做法是转成 HSL，把饱和度提到 0.42 以上、亮度压到 0.42 —— 色相不变，
 * 于是同一门课在课表里是淡块、在列表里是同一色相的深色条。
 */
export function courseAccent(hex: string): string {
  const value = hex.replace('#', '');
  const r = parseInt(value.slice(0, 2), 16) / 255;
  const g = parseInt(value.slice(2, 4), 16) / 255;
  const b = parseInt(value.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const l = (max + min) / 2;
  let h = 0;
  let sat = 0;
  if (d !== 0) {
    sat = d / (1 - Math.abs(2 * l - 1));
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const S = Math.max(0.42, Math.min(0.72, sat));
  const L = 0.42;
  const c = (1 - Math.abs(2 * L - 1)) * S;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = L - c / 2;
  let out: [number, number, number];
  if (h < 60) out = [c, x, 0];
  else if (h < 120) out = [x, c, 0];
  else if (h < 180) out = [0, c, x];
  else if (h < 240) out = [0, x, c];
  else if (h < 300) out = [x, 0, c];
  else out = [c, 0, x];
  const toHex = (n: number) => Math.round((n + m) * 255).toString(16).padStart(2, '0');
  return `#${toHex(out[0])}${toHex(out[1])}${toHex(out[2])}`;
}

type Palette = Record<keyof typeof colors, string>;
const night: Palette = {
  ...colors,
  bg: '#111923', surface: '#222F3D',
  glass: 'rgba(27,39,53,0.96)', glassDeep: 'rgba(27,38,51,0.99)',
  track: 'rgba(43,58,75,0.98)', glassEdge: 'rgba(183,210,239,0.18)',
  veil: 'rgba(18,27,39,0.97)',
  ink: '#F4F6FB', inkSoft: '#D4DEE9', inkFaint: '#B6C6D8',
  line: '#405167', lineStrong: '#687C91', primaryInk: '#FFAC8C', primarySoft: '#57372F',
  link: '#9FCFFF', linkSoft: '#233F5D', danger: '#FFAC9B', dangerSoft: '#492624',
  paper: '#111923', rule: '#405167', ruleStrong: '#687C91', border: '#405167',
  borderStrong: '#687C91', text: '#F4F6FB', textSecondary: '#D4DEE9', textTertiary: '#B6C6D8',
  accentSoft: '#57372F', pineSoft: '#57372F',
};

function themeFor(palette: Palette, dark: boolean) {
  const edge = { borderColor: palette.glassEdge };
  return {
    dark, colors: palette,
    glassCard: { ...glassCard, ...edge, backgroundColor: palette.glass },
    glassFloat: { ...glassFloat, ...edge, backgroundColor: palette.glassDeep },
    sheetSurface: { ...sheetSurface, ...edge, backgroundColor: palette.glassDeep },
    glassHeader: { ...glassHeader, backgroundColor: palette.veil },
    backdropDim: dark ? { backgroundColor: 'rgba(0,0,0,0.58)' } : backdropDim,
  };
}

const lightTheme = themeFor(colors, false);
const darkTheme = themeFor(night, true);
export function useTheme() {
  return useColorScheme() === 'dark' ? darkTheme : lightTheme;
}

/** 每种外观的静态样式只创建一次，切换时保留表单和滚动位置。 */
export function themedStyles<T>(create: (theme: typeof lightTheme) => T) {
  const light = create(lightTheme);
  const dark = create(darkTheme);
  return function useStyles() {
    return useColorScheme() === 'dark' ? dark : light;
  };
}

export function courseNightColor(hex: string) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return '#34465C';
  const channels = [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.66 - 87));
  return 'rgb(' + channels.map((c) => Math.max(32, c)).join(',') + ')';
}

export { coursePalette } from './palette';
