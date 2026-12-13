const c = require('../.tmp/courseText.js');

let pass = 0;
let fail = 0;
function eq(actual, expected, label) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) {
    pass += 1;
    console.log(`  ok   ${label}`);
  } else {
    fail += 1;
    console.log(`  FAIL ${label}\n       got ${a}\n       exp ${e}`);
  }
}

console.log('— 地点压短 —');
eq(c.shortRoom('主校区 材_406'), '材-406', '校区丢掉，只留楼 + 门牌');
eq(c.shortRoom('主校区 南2_404 (智慧教室)'), '南2-404', '括号说明不占格子');
eq(c.shortRoom('图书馆 4F'), '图书馆', '楼名 + 门牌超过一格就只留楼名');
eq(c.shortRoom('图书馆 A座'), '图书馆', '没有门牌数字时取最后一段前先看楼名（这里 A座 没数字，取末段）');
eq(c.shortRoom('主校区 实验楼 A302'), '实验楼', '拼不下就只留楼名，别裁成半截门牌');
eq(c.shortRoom('主校区 第一教学楼 305'), '第一教学楼', '楼名本身还行时也留楼名');
eq(c.shortRoom('3教305'), '3教305', '本来就是短的就原样留');
eq(c.shortRoom('主校区'), '主校区', '只有校区时用校区兜底');
eq(c.shortRoom('   '), '', '空白就是空');
eq(c.shortRoom(undefined), '', '没有地点也不炸');

console.log('— 老师名 —');
eq(c.shortTeacher('贾全利'), '贾全利', '正常名字原样');
eq(c.shortTeacher('范冰冰（答疑）'), '范冰冰', '去掉括号备注');
eq(c.shortTeacher('张 三'), '张三', '去掉空格');
eq(c.shortTeacher('欧阳修文李明'), '欧阳修文…', '挂了两个老师就截断');
eq(c.shortTeacher(''), '', '空');

console.log('— 分行 —');
// 一节 58 高的格子：50 可用，地点 + 老师各一行后还能放两行课程名
eq(c.planBlockText({ span: 1, cellH: 58, location: '主校区 材_406', teacher: '贾全利' }), {
  nameLines: 2,
  room: '材-406',
  teacher: '贾全利',
}, '一节的小块也放得下课程名 + 地点 + 老师');
eq(c.planBlockText({ span: 2, cellH: 58, location: '3教305', teacher: '张伟' }).nameLines, 4, '两节课块课程名给满 4 行');
eq(c.planBlockText({ span: 3, cellH: 58, location: '', teacher: '' }).nameLines, 4, '没有地点老师时最多 4 行');
eq(c.planBlockText({ span: 1, cellH: 58 }), { nameLines: 4, room: '', teacher: '' }, '一节无地点无老师 → 课程名吃满');

console.log('— 字号与行高 —');
eq(c.BLOCK_FONT >= 11, true, '课块字号不低于 11px');
eq(c.NAME_LINE >= c.BLOCK_FONT && c.META_LINE >= c.BLOCK_FONT, true, '行高不小于字号，放大后不裁字');

console.log('— 课名按块宽裁剪 —');
// 390 宽屏整格：课块约 51，扣掉描边和左右内边距剩 43.4，11px 一行四个汉字
const W = 43.4;
eq(c.fitName({ name: '高等数学', width: W, lines: 2 }), '高等数学', '排得下的课名原样返回');
eq(c.fitName({ name: '大学体育（羽毛球）', width: W, lines: 2 }), '大学体育', '括号说明整段省略，末行不留「球）」');
eq(c.fitName({ name: '马克思主义基本原理', width: W, lines: 2 }), '马克思主义基本…', '超长课名截断补省略号，末行不留孤字');
eq(c.fitName({ name: '材料科学与工程实验', width: W, lines: 2 }), '材料科学与工程…', '末字被挤到下一行时提前截断');
eq(
  c.fitName({ name: '材料力学习', width: W, lines: 2 }),
  '材料力\n学习',
  '排得下但末行孤字：两行均分重排，不丢字也不留孤字'
);
eq(
  c.fitName({ name: '高等数学（上）', width: 39.1, lines: 4 }).includes('…'),
  false,
  '四行放得下时不许截断（早先这里被裁成「高等学…」，课表更难读）'
);
eq(
  c.fitName({ name: '大学体育（羽毛球）', width: 39.1, lines: 4 }),
  '大学体育（羽毛球）',
  '三行排得下时括号说明整段保留，不切成半截'
);
eq(c.fitName({ name: '大学体育', width: 22.7, lines: 2, letterSpacing: -0.4 }), '大学体育', '半格宽并排两门课也放得下四个字');
eq(c.fitName({ name: '数字信号处理', width: 22.7, lines: 2, letterSpacing: -0.4 }), '数字信…', '半格宽排不下时截断，省略号跟着字走');
eq(c.fitName({ name: '', width: W, lines: 2 }), '', '空课名不炸');

console.log('— 按块宽取舍地点 —');
eq(
  c.planBlockText({ span: 1, cellH: 58, location: '主校区 材_406', teacher: '贾全利', width: 43.4 }),
  { nameLines: 2, room: '材-406', teacher: '贾全利' },
  '390 宽屏：地点老师各一行，课名两行'
);
eq(
  c.planBlockText({
    span: 1,
    cellH: 58,
    location: '主校区 南2_404 (智慧教室)',
    teacher: '贾全利',
    width: 39.1,
  }),
  { nameLines: 3, room: '', teacher: '贾全利' },
  '360 宽屏放不下「南2-404」就整条不显示，不留半个门牌'
);
eq(
  c.planBlockText({
    span: 1,
    cellH: 58,
    location: '主校区 材_406',
    teacher: '贾全利',
    width: 43.4,
    scale: 1.3,
  }),
  { nameLines: 3, room: '', teacher: '贾全利' },
  '字号放大 1.3 倍后门牌也放不下，整条让位'
);
eq(
  c.planBlockText({
    span: 1,
    cellH: 58,
    location: '主校区 材_406',
    teacher: '贾全利',
    width: 22.7,
    narrow: true,
  }),
  { nameLines: 4, room: '材-406', teacher: '贾全利' },
  '半格宽并排：地点老师不画，四行全给课名（仍带回给无障碍朗读）'
);

console.log(`\n${pass} 过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
