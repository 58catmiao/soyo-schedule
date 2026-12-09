// 查某个 ref 的 CI 状态（GitHub Actions check-runs + 旧式 status），不打印 token
// 用法: node check-ci.mjs <owner/repo> <ref>
import { execFileSync } from 'node:child_process';

const [repo, ref] = process.argv.slice(2);
if (!repo || !ref) {
  console.error('usage: node check-ci.mjs <owner/repo> <ref>');
  process.exit(2);
}

const out = execFileSync('git', ['credential', 'fill'], {
  input: 'protocol=https\nhost=github.com\n\n',
  encoding: 'utf8',
});
const token = /^password=(.+)$/m.exec(out)?.[1]?.trim();
if (!token) throw new Error('git credential 里没有 github.com 的 password');

const headers = {
  authorization: `Bearer ${token}`,
  accept: 'application/vnd.github+json',
  'user-agent': 'dsupdate-check-ci',
};

const [runsRes, statusRes] = await Promise.all([
  fetch(`https://api.github.com/repos/${repo}/commits/${ref}/check-runs?per_page=50`, { headers }),
  fetch(`https://api.github.com/repos/${repo}/commits/${ref}/status`, { headers }),
]);

let runs = [];
if (runsRes.ok) runs = (await runsRes.json()).check_runs ?? [];
else console.log('check-runs 查询失败:', runsRes.status);

if (!runs.length) console.log('check-runs: 暂无（可能还没开始跑）');
for (const r of runs) {
  console.log(`- [${r.status}/${r.conclusion ?? '-'}] ${r.name}`);
}

if (statusRes.ok) {
  const s = await statusRes.json();
  console.log(`combined status: ${s.state}（${s.total_count} 个）`);
  for (const st of s.statuses ?? []) console.log(`  · ${st.state}  ${st.context}`);
} else {
  console.log('status 查询失败:', statusRes.status);
}
