// 只读：检查 DSH 定时任务里写死的仓库路径是否跟随本工作区
import fs from 'node:fs';

const FILE = 'C:/Users/ymy/.dsh/storages/schedule.json';
const OLD_PATH = 'E:\\dsh_workfile\\dsh-sciwork';
const NEW_PATH = 'E:\\dsupdate\\dsh-sciwork';

const raw = fs.readFileSync(FILE, 'utf8');
const data = JSON.parse(raw);
const tasks = data?.tables?.tasks ?? {};

console.log('任务总数:', Object.keys(tasks).length);
for (const [id, t] of Object.entries(tasks)) {
  const prompt = t?.record?.prompt ?? '';
  const deliv = t?.deliveryHistory;
  console.log('\n--- ' + id);
  console.log('  record.title   :', t?.record?.title);
  console.log('  status         :', t?.status);
  console.log('  prompt→old path:', prompt.includes(OLD_PATH));
  console.log('  prompt→new path:', prompt.includes(NEW_PATH));
  console.log('  deliveryHistory:', Array.isArray(deliv) ? `array(${deliv.length})` : typeof deliv);
  if (deliv && typeof deliv === 'object' && !Array.isArray(deliv)) {
    console.log('  history keys   :', Object.keys(deliv).join(', '));
    const s = JSON.stringify(deliv);
    console.log('  history→old路径:', s.includes('dsh_workfile'));
    console.log('  history→new路径:', s.includes('dsupdate'));
  }
}
