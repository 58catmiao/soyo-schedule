const assert = require('node:assert/strict');
const test = require('node:test');
const Module = require('module');
const { DEFAULT_PERIODS, makeInitialSemester } = require('../.tmp/seed');
const { applyCaptured } = require('../.tmp/webimport');
const { buildReminders, RESCHEDULE_OPTIONS } = require('../.tmp/reminders');
const { sessionsOnDate, upcomingSessions, addDays, weekdayOf, weekOfDate } = require('../.tmp/schedule');
const { freshWeather } = require('../.tmp/weatherText');
const { selectToday, widgetGroups } = require('../.tmp/widget/select');
const { buildRecap } = require('../.tmp/recap');
const { busyCode, commonFree } = require('../.tmp/availability');
const { nextClass, timeline, examCountdown } = require('../.tmp/day');
const { editCourse, changes, parseData, switchTerm, mergeImport, importLibrary, readLibrary, exportLibrary } = require('../.tmp/library');

const semester = { name: '秋季', startDate: '2026-09-07', totalWeeks: 20, periods: DEFAULT_PERIODS };
const rows = ['2026-09-28', '2026-10-12'].map((date, i) => ({
  course_name: '材料实验', course_code: '082077-002', date,
  start_unit: 5, end_unit: 8, rooms: i ? 'B110' : 'A106', teachers: i ? '李老师' : '张老师',
}));
const data = applyCaptured(rows, semester);
const lab = data.courses[0];
const morning = new Date(2026, 9, 12, 7);
const exam = { id: 'e', name: '英语', date: '2026-10-12', time: '09:00', room: 'B302' };

test('导入的分周教室与老师在首页、通知、小组件及回顾一致', () => {
  assert.equal(data.courses.length, 1);
  assert.equal(nextClass(data.courses, semester, morning).course.teacher, '李老师');
  assert.equal(sessionsOnDate(data.courses, semester, morning)[0].course.location, 'B110');
  assert.equal(selectToday(data, morning).remaining[0].location, 'B110');
  assert.match(buildReminders(data.courses, semester, morning)[0].title, /B110/);
  assert.deepEqual(buildRecap(semester, data.courses).rooms.map((x) => x.name).sort(), ['A106', 'B110']);
});
test('非法、反向、学期外和越界节次不会生成空课程', () => {
  for (const patch of [{ date: '2026-08-30' }, { start_unit: 0 }, { end_unit: 11 }, { start_unit: 5.1 }, { end_unit: 3 }]) {
    assert.equal(applyCaptured([{ ...rows[0], ...patch }], semester).courses.length, 0);
  }
});
test('缩短学期时保留原课次，课表和通知同时停排', () => {
  const shorter = { ...semester, totalWeeks: 5 };
  assert.equal(upcomingSessions([lab], shorter, morning, 21).length, 0);
  assert.equal(sessionsOnDate([lab], shorter, morning).length, 0);
  assert.equal(parseData(JSON.stringify({ ...data, semester: shorter })).courses[0].weeks[1], 6);
});
test('只跳过无效记录，并报告数量', () => {
  const result = applyCaptured([...rows, { ...rows[0], start_unit: 11 }], semester);
  assert.equal(result.skipped, 1);
  assert.equal(result.courses.length, 1);
});
test('零点跨周和缓存失效不混入旧天气', () => {
  const before = new Date(2026, 9, 11, 23, 59);
  const after = new Date(2026, 9, 12);
  const weather = { fetchedAt: before.getTime() };
  assert.equal(freshWeather(weather, before), true);
  assert.equal(freshWeather(weather, after), false);
  assert.equal(nextClass([lab], semester, before).week, 6);
  assert.equal(nextClass([lab], semester, after).when, '下一节');
  assert.equal(nextClass([lab], semester, new Date(2026, 9, 12, 13, 42)).countdown, '18 分钟后上课');
  assert.equal(nextClass([lab], semester, new Date(2026, 9, 12, 17, 39)).countdown, '1 分钟后下课');
  assert.equal(nextClass([lab], semester, new Date(2026, 9, 12, 17, 40)), null);
});
test('日视图按最晚结束时刻计算课间，重叠不产生假空档', () => {
  const courses = [{ ...lab, periodStart: 1, periodEnd: 4 }, { ...lab, periodStart: 2, periodEnd: 3 }, lab];
  const list = timeline({ semester, courses }, morning, morning);
  assert.equal(list[1].overlap, true);
  assert.equal(list[2].gap, 130);
});
test('保留整门课修改，继续同步教务未手改的分周信息', () => {
  const manual = { ...lab, id: 'c-manual', name: '自习' };
  const local = editCourse(lab, { ...lab, name: '实验', color: '#123456', bring: '实验服' });
  const remote = applyCaptured([rows[0], { ...rows[1], rooms: 'B111' }], semester);
  const before = { semester, courses: [local, manual] };
  const after = mergeImport(before, remote, true);
  assert.deepEqual(after.courses.map((x) => x.name), ['实验', '自习']);
  assert.equal(after.courses[0].bring, '实验服');
  assert.equal(after.courses[0].byWeek[6].location, 'B111');
  assert.deepEqual(changes(before, after).map((row) => row.kind), ['换教室']);
  assert.equal(mergeImport(before, remote, false).courses.length, 1);
  const synced = mergeImport(data, remote, true);
  assert.equal(mergeImport(synced, { ...remote, courses: [] }, true).courses.length, 0);
  assert.equal(mergeImport(after, { ...remote, courses: [] }, true).courses.length, 2);
  const edited = editCourse(local, { ...local, location: 'C109' });
  assert.equal(sessionsOnDate([edited], semester, morning)[0].course.location, 'C109');
  assert.equal(sessionsOnDate([edited], semester, morning)[0].course.teacher, '李老师');
});
test('核对新增、取消和移时', () => {
  const moved = { ...lab, id: 'web-082077-002-2-5-8', weekday: 2 };
  const empty = { semester, courses: [] };
  assert.equal(changes(empty, data)[0].kind, '新增');
  assert.equal(changes(data, empty)[0].kind, '取消');
  assert.equal(changes(data, { semester, courses: [moved] })[0].kind, '调课');
});
test('学期切换、清空、重启和文件恢复保留待办与独立考试', () => {
  const saved = { ...data, exams: [exam], todos: [{ id: 't', title: '查资料', date: exam.date, done: false }] };
  const cleared = parseData(JSON.stringify(switchTerm(saved, { semester, courses: [] })));
  assert.equal(cleared.previous.courses.length, 1);
  const recovered = switchTerm(cleared, cleared.previous);
  const spring = switchTerm(recovered, { semester: { ...semester, startDate: '2027-03-01' }, courses: [] });
  assert.equal(spring.history.length, 1);
  assert.equal(spring.exams, undefined);
  const again = switchTerm(spring, spring.history[0]);
  assert.equal(again.previous.courses.length, 1);
  const file = readLibrary(exportLibrary(spring));
  assert.equal(file.previous, undefined);
  const next = importLibrary(saved, file);
  assert.equal(next.todos.length, 1);
  assert.deepEqual(switchTerm(next, next.history[0]).exams, [exam]);
});
test('损坏、非本应用和不合法的日期/周次文件一律拒绝', () => {
  assert.throws(() => readLibrary(JSON.stringify(data)));
  for (const patch of [{ weeks: [0] }, { color: null }, { periodStart: 0 }, { byWeek: { 2: { name: '无效' } } }]) {
    assert.throws(() => readLibrary(exportLibrary({ semester, courses: [{ ...lab, ...patch }] })));
  }
  assert.throws(() => readLibrary(exportLibrary({ ...data, exams: [{ ...exam, date: '2026-02-30' }] })));
});
test('多人忙闲码仅含指定周和节次，异周拒绝', () => {
  const code = busyCode(data, 6);
  assert.equal(code, 'soyo1.2026-10-12.10.6o.0.0.0.0.0.0');
  const other = busyCode({ semester, courses: [{ ...lab, periodStart: 1, periodEnd: 3 }] }, 6);
  assert.deepEqual(commonFree(data, 6, code + '\n' + other)[0], ['4', '9–10']);
  assert.throws(() => commonFree(data, 6, busyCode(data, 4)));
  assert.throws(() => commonFree(data, 6, code + 'x'));
});
test('明日预告按 21 点生成，考试时间独立，跳过无课日期', () => {
  const opts = { ...RESCHEDULE_OPTIONS, exams: [exam], evening: true };
  const dayBefore = addDays(morning, -1);
  const plan = buildReminders([{ ...lab, bring: '实验服' }], semester, dayBefore, opts);
  assert.equal(plan.length, 3);
  assert.equal(plan[0].fireAt.getHours(), 21);
  assert.match(plan[0].body, /实验服/);
  assert.match(plan[0].body, /证件/);
  assert.equal(plan[1].fireAt.getMinutes(), 45);
  assert.equal(examCountdown(exam, dayBefore), '明天考试');
  assert.equal(buildReminders([], semester, dayBefore, { ...opts, exams: [] }).length, 0);
});
test('小组件按宽高在下一节、今天和双日之间切换', () => {
  const all = { semester, courses: [lab, { ...lab, weekday: 2 }] };
  assert.match(widgetGroups(all, morning, 180, 110)[0].label, /下一节/);
  assert.equal(widgetGroups(all, morning, 280, 220).length, 1);
  assert.deepEqual(widgetGroups(all, morning, 340, 220).map((g) => g.label), ['今天', '明天']);
});
test('热力图按实际占用的节次去重，课程分布按课次统计', () => {
  const stats = buildRecap(semester, [lab, { ...lab, periodStart: 1, periodEnd: 10 }]);
  assert.equal(stats.heat[5][0], 10);
  assert.equal(stats.fullDays, 2);
  assert.equal(stats.bySubject[0].count, 4);
});

// 编译真实的 hook 与原生适配层，替换 React 生命周期、权限与系统队列。
const noop = async () => {};
const memory = new Map();
const store = { getItem: async (key) => memory.get(key) ?? null, setItem: async (key, value) => { memory.set(key, value); } };
const native = { cancelAllScheduledNotificationsAsync: noop, scheduleNotificationAsync: noop,
  getAllScheduledNotificationsAsync: noop, setNotificationHandler: noop, deleteNotificationChannelAsync: noop,
  setNotificationChannelAsync: noop, AndroidImportance: {}, AndroidNotificationPriority: {},
  AndroidNotificationVisibility: {}, AndroidAudioUsage: {}, AndroidAudioContentType: {},
  SchedulableTriggerInputTypes: { DATE: 'date' }, getPermissionsAsync: async () => ({ granted: true }) };
const react = { useCallback: (x) => x, useRef: (value) => ({ current: value }) };
const mocks = {
  '@react-native-async-storage/async-storage': store,
  react, 'react-native': { Platform: { OS: 'android' }, AppState: { addEventListener: () => ({ remove() {} }) } },
  'expo-notifications': native,
  '../permissions': { readPermissions: async () => ({ notifications: 'granted', exactAlarm: 'granted' }), loadPermissionPrompted: async () => true },
};
const load = Module._load;
let storage, useReminderScheduling, api;
try {
  Module._load = function (name) { return mocks[name] ?? load.apply(this, arguments); };
  storage = require('../.tmp/storage');
  api = require('../.tmp/notifications');
  ({ useReminderScheduling } = require('../.tmp/hooks/useReminderScheduling'));
} finally {
  Module._load = load;
}
test('首次安装、读失败、坏存档和恢复互相区分', async () => {
  assert.equal(await storage.loadData(), null);
  const key = 'soyo.data.v1';
  memory.set(key, '{broken');
  await assert.rejects(storage.loadData());
  assert.equal(memory.get(key), '{broken');
  assert.equal(await storage.saveData(data), true);
  assert.equal((await storage.loadData()).courses.length, 1);
  memory.delete(key);
  await assert.rejects(storage.loadData());
  assert.equal((await storage.loadRecovery()).courses[0].name, lab.name);
  store.getItem = async () => { throw Error('I/O'); };
  await assert.rejects(storage.loadData());
});
async function schedule({ empty, failFirst, missing, disabled, abort } = {}) {
  const effects = [], state = [], sent = [];
  let index = 0, cleared = 0;
  react.useState = (value) => {
    const i = index++;
    if (!(i in state)) state[i] = value;
    return [state[i], (v) => { state[i] = v; }];
  };
  react.useEffect = (fn) => effects.push(fn);
  const term = makeInitialSemester();
  const date = addDays(new Date(), 1);
  const w = weekOfDate(date, term);
  const courses = empty ? [] : [{ ...lab, weekday: weekdayOf(date), weeks: [w, w + 1, w + 2] }];
  const run = () => useReminderScheduling({ semester: term, courses }, { enabled: !disabled, leadMinutes: 15 }, '今日下雨');
  native.cancelAllScheduledNotificationsAsync = async () => { cleared++; };
  let count = 0;
  native.scheduleNotificationAsync = async (entry) => {
    if (++count === 1 && failFirst) throw Error('系统拒绝');
    sent.push(entry);
    return String(count);
  };
  native.getAllScheduledNotificationsAsync = async () => missing ? [] : Array.from({ length: count }, (_, i) => ({ identifier: String(i + 1) }));
  run();
  const cleanups = effects.map((fn) => fn());
  if (abort) cleanups.forEach((fn) => fn?.());
  await new Promise((resolve) => setImmediate(resolve));
  index = 0;
  const view = run();
  return { cleared, sent, view };
}
test('正式提醒通过原生队列确认三条，测试按钮独立', async () => {
  const { cleared, sent, view } = await schedule();
  assert.equal(cleared, 1);
  assert.equal(sent.length, 3);
  assert.equal(view.scheduledCount, 3);
  assert.match(view.nextReminderLabel, /材料实验/);
  assert.equal(sent.some((s) => s.content.body.includes('今日下雨')), false);
  await api.sendTestReminder();
  assert.equal(sent.length, 4);
});
test('空表与关闭都撤销旧提醒，过期任务不动系统队列', async () => {
  for (const options of [{ empty: true }, { disabled: true }]) {
    const { cleared, view } = await schedule(options);
    assert.equal(cleared, 1);
    assert.equal(view.scheduledCount, 0);
    assert.equal(view.nextReminderLabel, null);
  }
  assert.equal((await schedule({ abort: true })).cleared, 0);
});
test('部分失败只显示已排上的下一条，系统未确认不伪报成功', async () => {
  const partial = await schedule({ failFirst: true });
  assert.equal(partial.view.scheduledCount, 2);
  assert.match(partial.view.scheduleError, /2 \/ 3/);
  const first = partial.sent[0].trigger.date;
  assert.ok(partial.view.nextReminderLabel.startsWith(first.getMonth() + 1 + ' 月 ' + first.getDate() + ' 日'));
  const missing = await schedule({ missing: true });
  assert.equal(missing.view.scheduledCount, null);
  assert.equal(missing.view.nextReminderLabel, null);
  assert.match(missing.view.scheduleError, /0 \/ 3/);
});
