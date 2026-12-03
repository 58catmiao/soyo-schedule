const w = require('../.tmp/weatherText.js');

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

const sample = (over = {}) => ({
  code: 61,
  tempMin: 4.4,
  tempMax: 11.2,
  humidity: 78.3,
  windSpeed: 12.4,
  hours: [],
  fetchedAt: 1_800_000_000_000,
  ...over,
});

console.log('— 天气码 —');
eq(w.describeCode(0), { text: '晴', kind: 'sun' }, '0 是晴');
eq(w.describeCode(3).kind, 'cloud', '3 是阴 → 云的插画');
eq(w.describeCode(61).text, '小雨', '61 小雨');
eq(w.describeCode(75).kind, 'snow', '75 大雪 → 雪');
eq(w.describeCode(95).kind, 'storm', '95 雷阵雨');
eq(w.describeCode(12345), { text: '多云', kind: 'cloud' }, '认不出的码按多云兜底');

console.log('— 收数 —');
const rain = w.buildWeather(sample());
eq(w.headlineOf(rain), '4–11℃ · 小雨', '温度取整、文案照设计稿');
eq([rain.tempMin, rain.tempMax, rain.humidity, rain.windSpeed], [4, 11, 78, 12], '小数四舍五入');

console.log('— 建议 —');
eq(w.tipsOf(rain), ['带伞', '加件外套'], '小雨 + 低温 → 带伞 + 加外套');
eq(w.tipsOf(w.buildWeather(sample({ code: 0, tempMin: 30, tempMax: 35, windSpeed: 5 }))), ['防晒'], '大晴天只提防晒');
eq(w.tipsOf(w.buildWeather(sample({ code: 3, tempMin: 15, tempMax: 22, windSpeed: 5 }))), [], '舒服的天不啰嗦');
eq(
  w.tipsOf(w.buildWeather(sample({ code: 73, tempMin: -3, tempMax: 2, windSpeed: 40 }))),
  ['路滑慢走', '加件外套'],
  '雪天最多两条建议'
);

console.log('— 通知里那一句 —');
eq(w.reminderLine(rain), '🌧️ 4–11℃ 小雨·带伞', '横幅正文压短：温度 + 天气 + 两字建议');
eq(w.reminderLine(null), '', '没有天气就不加');
eq(
  w.reminderLine(w.buildWeather(sample({ code: 0, tempMin: 31, tempMax: 36, windSpeed: 5 }))),
  '☀️ 31–36℃ 晴·防晒',
  '非带伞类的建议也压成两个字'
);

console.log('— 展开卡的小格子 —');
const hours = Array.from({ length: 24 }, (_, h) => ({ hour: h, temp: h }));
const noon = new Date(2026, 11, 2, 12, 20, 0);
eq(
  w.pickHourPoints(hours, noon).map((p) => p.hour),
  [13, 16, 19, 22],
  '中午看：13/16/19/22 点'
);
const late = new Date(2026, 11, 2, 22, 10, 0);
eq(w.pickHourPoints(hours, late).length, 4, '跨天也凑够四格');
eq(w.pickHourPoints([], noon), [], '没有逐时数据就不画格子');

console.log(`\n${pass} 过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
