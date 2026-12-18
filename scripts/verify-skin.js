const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { skinFor } = require('../.tmp/skin');
const { parseISODate, addDays } = require('../.tmp/schedule');

const seasonOf = (iso) => skinFor(parseISODate(iso)).scene;
const spring = { startDate: '2026-03-02', totalWeeks: 18 };

test('每个换季零点都按本地日期切换', () => {
  for (const [date, from, to] of [
    ['2026-03-01', 'winter', 'spring'], ['2026-06-01', 'spring', 'summer'],
    ['2026-09-01', 'summer', 'autumn'], ['2026-12-01', 'autumn', 'winter'],
  ]) {
    assert.equal(skinFor(new Date(+parseISODate(date) - 1)).scene, from);
    assert.equal(seasonOf(date), to);
  }
  assert.equal(seasonOf('2028-02-29'), 'winter');
});

test('开学后前三周、期中与最后三周使用当季景色，学期外撤掉图案', () => {
  const at = (day) => skinFor(addDays(parseISODate(spring.startDate), day), spring);
  assert.deepEqual(at(-1), { scene: 'spring', phase: null });
  assert.equal(at(0).phase, 'start');
  assert.equal(at(20).phase, 'start');
  assert.equal(at(21).phase, 'mid');
  assert.deepEqual(at(104), { scene: 'summer', phase: 'mid' });
  assert.deepEqual(at(105), { scene: 'summer', phase: 'final' });
  assert.equal(at(125).phase, 'final');
  assert.deepEqual(at(126), { scene: 'summer', phase: null });
  const short = { ...spring, totalWeeks: 1 };
  assert.equal(skinFor(parseISODate(short.startDate), short).phase, 'final');
});

test('换学期重新计算装饰，跨进冬天也能看到期中和期末', () => {
  const date = parseISODate('2026-12-17');
  const term = { startDate: '2026-09-07', totalWeeks: 20 };
  assert.deepEqual(skinFor(date, term), { scene: 'winter', phase: 'mid' });
  assert.deepEqual(skinFor(date, { ...term, totalWeeks: 17 }), { scene: 'winter', phase: 'final' });
  assert.deepEqual(skinFor(date, spring), { scene: 'winter', phase: null });
});

test('元旦从 12 月 24 日持续到 1 月 3 日结束，节日优先于期末', () => {
  const term = { startDate: '2026-09-07', totalWeeks: 18 };
  const at = (iso) => skinFor(new Date(iso), term);
  assert.deepEqual(at('2026-12-23T23:59:59'), { scene: 'winter', phase: 'final' });
  assert.deepEqual(at('2026-12-24T00:00:00'), { scene: 'newyear', phase: null });
  assert.equal(at('2027-01-01T12:00:00').scene, 'newyear');
  assert.deepEqual(at('2027-01-03T23:59:59'), { scene: 'newyear', phase: null });
  assert.deepEqual(at('2027-01-04T00:00:00'), { scene: 'winter', phase: 'final' });
});

test('中秋前一日到后一日整天有效，跨月也不提前结束', () => {
  const term = { startDate: '2026-09-07', totalWeeks: 18 };
  assert.equal(seasonOf('2026-09-23'), 'autumn');
  for (const day of [24, 25, 26]) {
    for (const hour of [0, 14, 23]) {
      assert.deepEqual(skinFor(new Date(2026, 8, day, hour, 59, 59), term),
        { scene: 'midautumn', phase: null });
    }
  }
  assert.equal(seasonOf('2026-09-27'), 'autumn');
  assert.equal(seasonOf('2031-09-30'), 'midautumn');
  assert.equal(seasonOf('2031-10-02'), 'midautumn');
  assert.equal(seasonOf('2040-09-20'), 'midautumn');
  assert.equal(seasonOf('2041-09-20'), 'autumn');
});

test('全部场景都有明确的本地日、夜图，单图保持在 20 KiB 内', () => {
  // 使用文件名模拟 Metro 返回的资源标识，验证选择关系和文件本身。
  const old = require.extensions['.jpg'];
  require.extensions['.jpg'] = (mod, filename) => { mod.exports = filename; };
  try {
    const { campusFor } = require('../.tmp/campus');
    for (const scene of ['spring', 'summer', 'autumn', 'winter', 'midautumn', 'newyear']) {
      assert.notEqual(campusFor(scene, false).paper, campusFor(scene, true).paper);
      for (const dark of [false, true]) {
        const { image } = campusFor(scene, dark);
        assert.equal(path.basename(image), scene + (dark ? '-night.jpg' : '.jpg'));
        const bytes = fs.readFileSync(image);
        assert.ok(bytes.length <= 20480 && bytes.length > 0);
        assert.equal(bytes.readUInt16BE(0), 0xffd8);
        assert.equal(bytes.readUInt16BE(bytes.length - 2), 0xffd9);
      }
    }
  } finally {
    if (old) require.extensions['.jpg'] = old;
    else delete require.extensions['.jpg'];
  }
});
