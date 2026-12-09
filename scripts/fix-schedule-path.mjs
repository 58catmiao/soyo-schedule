// 把 schedule 存储里「任务定义」的旧仓库路径改成新路径。
//
// 只改 tables.tasks[*].record.prompt（未来重新启用时用的定义），
// 不动 deliveryHistory[*].prompt —— 那是「当时实际投递了什么」的历史记录。
//
// 用法：
//   node tools/fix-schedule-path.mjs                 # 只看计划（dry-run）
//   node tools/fix-schedule-path.mjs --apply         # 真写
import fs from 'node:fs';

const FILE = 'C:/Users/ymy/.dsh/storages/schedule.json';

// 解析后的字符串是单反斜杠；文件原文里是 JSON 转义后的双反斜杠。
// 两种形态都由解码值推导，避免手写转义写错。
const OLD = 'E:\\dsh_workfile\\dsh-sciwork';   // 解码后的真实路径
const NEW = 'E:\\dsupdate\\dsh-sciwork';
const escapeJson = (s) => JSON.stringify(s).slice(1, -1);
const OLD_RAW = escapeJson(OLD);               // 文件原文里的形态
const NEW_RAW = escapeJson(NEW);

const apply = process.argv.includes('--apply');
const raw = fs.readFileSync(FILE, 'utf8');

// 先按结构确认要改谁，再按文本精确替换（保住原有格式）
const parsed = JSON.parse(raw);
const tasks = parsed.tables?.tasks ?? {};
const targets = [];
for (const [id, row] of Object.entries(tasks)) {
  const prompt = row?.record?.prompt;
  if (typeof prompt === 'string' && prompt.includes(OLD)) {
    targets.push({ id, count: prompt.split(OLD).length - 1 });
  }
}

console.log('文件中旧路径出现次数（含 deliveryHistory）:', raw.split(OLD_RAW).length - 1);
console.log('需要改的任务定义:', JSON.stringify(targets, null, 2));

if (targets.length === 0) {
  console.log('没有需要改的任务定义。');
  process.exit(0);
}

// record.prompt 的位置在 deliveryHistory 之前，只替换第一次出现
const at = raw.indexOf(OLD_RAW);
const before = raw.slice(0, at);
if (!before.includes('"record"') || before.includes('"deliveryHistory"')) {
  console.error('目标位置不在 record 段内，拒绝写入（避免误改历史记录）。');
  process.exit(2);
}
const out = before + NEW_RAW + raw.slice(at + OLD_RAW.length);

const check = JSON.parse(out);
for (const [id, row] of Object.entries(check.tables.tasks)) {
  console.log(`校验 ${id}: record.prompt 含新路径 = ${row.record.prompt.includes(NEW)}`);
}
if (JSON.stringify(check.tables.tasks) === JSON.stringify(parsed.tables.tasks)) {
  console.log('提示: 结构完全一致（只有文本路径变化）。');
}

if (!apply) {
  console.log('\n[dry-run] 未写入。加 --apply 生效。');
  process.exit(0);
}
fs.writeFileSync(FILE, out, 'utf8');
console.log('\n已写入:', FILE);