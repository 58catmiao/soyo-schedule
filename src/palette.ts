/**
 * 课程色板。
 *
 * 单开一个纯 TS 文件：网页导入的归并逻辑（`webimport/merge.ts`）也要用它，
 * 而那份逻辑是「不 import 原生模块、能在 Node 里直接跑」的。
 * 导入端以前自己抄了一套近似色，两边一个都不重合 —— 于是「导入的课一编辑就变浅蓝」。
 */

/** 课块底色：淡而可辨，压在柔光底上都能认出是哪门课 */
export const coursePalette: string[] = [
  '#D9E6F8',
  '#FAD9D8',
  '#D5EDDD',
  '#FBEFC6',
  '#E4DCF8',
  '#FADCC6',
  '#CFEDEC',
  '#E7E2D4',
];
