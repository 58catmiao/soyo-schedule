// 学期回顾的统计口径。跑之前先 npm run build:test 把 src/recap.ts 编到 .tmp。
const r = require('../.tmp/recap.js');
const s = require('../.tmp/schedule.js');

const semester = {
  name: '2026 秋',
  startDate: '2026-09-07', // 周一
  totalWeeks: 18,
  periods: Array.from({ length: 10 }, (_, i) => ({
    period: i + 1,
    start: '08:00',
    end: '08:45',
  })),
};

// 郑大真实作息（和 src/seed.ts 的 DEFAULT_PERIODS 同款）：
// 大节之间 30 分钟，4→5 节隔着 130 分钟午休——连堂那条「时间间隔」规则要靠它来验
const realSemester = {
  ...semester,
  periods: [
    { period: 1, start: '08:00', end: '08:45' },
    { period: 2, start: '08:55', end: '09:40' },
    { period: 3, start: '10:10', end: '10:55' },
    { period: 4, start: '11:05', end: '11:50' },
    { period: 5, start: '14:00', end: '14:45' },
    { period: 6, start: '14:55', end: '15:40' },
    { period: 7, start: '16:00', end: '16:45' },
    { period: 8, start: '16:55', end: '17:40' },
    { period: 9, start: '19:00', end: '19:45' },
    { period: 10, start: '19:55', end: '20:40' },
  ],
};

const course = (id, name, weekday, periodStart, periodEnd, weeks, location) => ({
  id,
  name,
  weekday,
  periodStart,
  periodEnd,
  weeks,
  color: '#fff',
  location,
});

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

// 一份把每个口径都占到的课表，下面绝大多数断言都对着它
// 地点只用「校区 + 门牌」这种 shortRoom 各版都认得的写法，免得它一改就误伤这边的断言
const stats = r.buildRecap(semester, [
  course('1', '高数', 1, 1, 2, [1, 2, 3, 4, 5, 6, 7, 8], '主校区 3_305'),
  course('2', '大物', 3, 3, 4, [1, 2, 3, 4, 5, 6, 7, 8], '主校区 材_406'),
  course('3', '英语', 3, 1, 2, [1, 2, 3, 4, 5, 6], '主校区 108'),
  course('4', '电路', 5, 1, 1, [1, 2, 3, 4]),
  course('5', '体育', 7, 5, 6, [2, 4, 6], '线上'),
]);

console.log('— 空课表：不弹回顾 —');
const empty = r.buildRecap(semester, []);
eq(empty.totalSessions, 0, '一节课都没有');
eq(r.hasRecap(empty), false, 'hasRecap 为 false，调用方据此不弹');
eq(empty.busiestWeek, 0, '没有最忙的一周');
eq(empty.busiestWeekDays, [0, 0, 0, 0, 0, 0, 0], '最忙一周的七天全是 0');
eq(empty.earlyCount, 0, '没有早八');
eq(empty.earlyWeeks, [], '没有早八的周');
eq(empty.topRoom, '', '没有最常去的教室');
eq(empty.topRoomCount, 0, '教室次数是 0');
eq(empty.rooms, [], '教室排行是空数组');
eq(empty.longestStreak, 0, '没有连堂');
eq(empty.streakWeekday, null, '星期几为空');
eq(empty.streakCourses, [], '连堂明细为空');
eq(empty.weekCounts.length, 18, '柱状图仍按总周数留 18 根');
eq(empty.periodCounts.length, 10, '每节占用数按作息表留位');
eq(empty.totalWeeksWithClass, 0, '有课的周是 0');
eq(empty.avgPerWeek, 0, '平均课时是 0（不是 NaN）');
eq(empty.lightestWeek, 0, '最轻的一周是 0');
eq(r.hasRecap(stats), true, '有课就是 true');

console.log('— 总课时与每周柱子 —');
eq(stats.totalSessions, 29, '一节课 = 一门课一周 × 一次上课');
eq(stats.weekCounts, [4, 5, 4, 5, 3, 4, 2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], '18 周的课时');
eq(stats.totalWeeksWithClass, 8, '有课的周数');
eq(stats.avgPerWeek, 4, '平均每周课时按有课的 8 周除（29 / 8 ≈ 3.6 → 4）');
eq(stats.lightestWeek, 7, '最轻的一周取靠前的');
eq(stats.lightestWeekCount, 2, '最轻那一周的课时');

console.log('— 单双周 —');
const odd = r.buildRecap(semester, [
  course('o', '单周课', 2, 1, 2, s.expandWeeks(1, 18, 'odd')),
]);
const even = r.buildRecap(semester, [
  course('e', '双周课', 2, 1, 2, s.expandWeeks(1, 18, 'even')),
]);
eq(odd.totalSessions, 9, '1-18 单周上 9 次');
eq(even.totalSessions, 9, '2-18 双周上 9 次');
eq(odd.weekCounts.filter((n) => n === 1).length, 9, '单周课落在 9 个柱子上');
eq(
  r.buildRecap(semester, [
    course('o', '单周课', 2, 1, 2, s.expandWeeks(1, 18, 'odd')),
    course('e', '双周课', 3, 1, 2, s.expandWeeks(1, 18, 'even')),
  ]).weekCounts.every((n) => n === 1),
  true,
  '单双周拼起来每周正好一节'
);

console.log('— 学期外的周次 —');
eq(
  r.buildRecap(semester, [course('x', '旧数据', 1, 1, 2, [17, 18, 19, 20])]).totalSessions,
  2,
  '总周数是 18 时，第 19、20 周不算（否则总数和柱子对不上）'
);
eq(
  r.buildRecap({ ...semester, totalWeeks: 0 }, [course('x', '旧数据', 1, 1, 2, [1])])
    .totalSessions,
  0,
  '总周数为 0 时不统计'
);

console.log('— 早八 —');
eq(stats.earlyCount, 18, '只数从第 1 节开始的课');
eq(stats.earlyWeeks, [1, 2, 3, 4, 5, 6, 7, 8], '有早八的周');
eq(stats.earlyWeekdays, [8, 0, 6, 0, 4, 0, 0], '早八按星期几分');
eq(
  r.buildRecap(semester, [course('m', '九点的课', 1, 2, 3, [1, 2])]).earlyCount,
  0,
  '从第 2 节开始的不算早八'
);

console.log('— 最忙的一周 —');
eq(stats.busiestWeek, 2, '并列时取靠前的一周');
eq(stats.busiestWeekCount, 5, '那一周的课时');
eq(stats.busiestWeekDays, [1, 0, 2, 0, 1, 0, 1], '那周每天几节');

console.log('— 连堂 —');
eq(stats.longestStreak, 4, '1-2 节接 3-4 节算 4 节连堂');
eq(stats.streakWeekday, 3, '连堂发生在周三');
eq(stats.streakWeek, 1, '连堂发生在第 1 周');
eq(stats.streakStartPeriod, 1, '连堂从第 1 节开始');
eq(stats.streakEndPeriod, 4, '连堂到第 4 节');
eq(stats.streakCourses, ['英语', '英语', '大物', '大物'], '每一节是哪门课');
eq(
  r.buildRecap(semester, [
    course('a', 'A', 1, 1, 2, [1]),
    course('b', 'B', 1, 4, 5, [1]),
  ]).longestStreak,
  2,
  '节次中间空一节就断开'
);
eq(
  r.buildRecap(semester, [course('a', '四节连上', 1, 1, 4, [1])]).longestStreak,
  4,
  '一门课一口气占 4 节也是 4 节连堂'
);
eq(
  r.buildRecap(semester, [
    course('a', 'A', 1, 1, 2, [1]),
    course('b', 'B', 2, 3, 4, [1]),
  ]).longestStreak,
  2,
  '不在同一天不能接成连堂'
);

console.log('— 连堂跨午休 —');
eq(
  r.buildRecap(realSemester, [course('a', '连上八节', 1, 1, 8, [1])]).longestStreak,
  4,
  '周一 1–8 节中间隔着午休，最长一口气只有 1–4 节'
);
eq(
  r.buildRecap(realSemester, [
    course('a', 'A', 1, 1, 2, [1]),
    course('b', 'B', 1, 3, 4, [1]),
  ]).longestStreak,
  4,
  '1-2 接 3-4 只隔 30 分钟大节间，仍算 4 节连堂'
);
eq(
  r.buildRecap(realSemester, [
    course('a', 'A', 1, 5, 6, [1]),
    course('b', 'B', 1, 7, 8, [1]),
  ]).longestStreak,
  4,
  '5-6 接 7-8 只隔 20 分钟，算 4 节连堂'
);
eq(
  r.buildRecap(realSemester, [
    course('a', 'A', 1, 1, 2, [1]),
    course('b', 'B', 1, 5, 6, [1]),
  ]).longestStreak,
  2,
  '1-2 节到 5-6 节隔着午休，不能连成 4 节'
);

console.log('— 最常去的教室 —');
eq(stats.topRoom, '3-305', '地点按 shortRoom 压短后计数');
eq(stats.topRoomCount, 8, '并列取名字靠前的');
eq(stats.rooms, [
  { name: '3-305', count: 8 },
  { name: '材-406', count: 8 },
  { name: '108', count: 6 },
], '排行只留前三');
eq(stats.periodCounts, [18, 14, 8, 8, 3, 3, 0, 0, 0, 0], '每节被排了多少次课');
const noRoom = r.buildRecap(semester, [course('n', '没填地点', 1, 1, 2, [1])]);
eq(noRoom.topRoom, '', '全都没填地点时兜底成空串');
eq(noRoom.rooms, [], '没有教室就没有排行');
eq(
  r.buildRecap(semester, [course('w', '网课', 4, 3, 4, [1], '线上')]).topRoom,
  '线上',
  '没有门牌号时 shortRoom 取最后一段兜底'
);

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
