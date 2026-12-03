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

console.log(`\n${pass} 过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
