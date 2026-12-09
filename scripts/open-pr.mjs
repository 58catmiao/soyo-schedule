// 用 git 已保存的 GitHub 凭据创建 PR（不落 token、不打印 token）
// 用法: node open-pr.mjs <owner/repo> <head> <base> <title> [bodyFile]
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const [repo, head, base, title, bodyFile] = process.argv.slice(2);
if (!repo || !head || !base || !title) {
  console.error('usage: node open-pr.mjs <owner/repo> <head> <base> <title> [bodyFile]');
  process.exit(2);
}

function getToken() {
  const out = execFileSync('git', ['credential', 'fill'], {
    input: 'protocol=https\nhost=github.com\n\n',
    encoding: 'utf8',
  });
  const m = /^password=(.+)$/m.exec(out);
  if (!m) throw new Error('git credential 里没有 github.com 的 password');
  return m[1].trim();
}

const token = getToken();
const headers = {
  authorization: `Bearer ${token}`,
  accept: 'application/vnd.github+json',
  'user-agent': 'dsupdate-open-pr',
  'content-type': 'application/json',
};

const owner = repo.split('/')[0];

// 先看有没有已开的 PR（同 head）
const listRes = await fetch(
  `https://api.github.com/repos/${repo}/pulls?state=open&head=${owner}:${encodeURIComponent(head)}&per_page=10`,
  { headers },
);
if (listRes.ok) {
  const list = await listRes.json();
  if (Array.isArray(list) && list.length) {
    console.log('已存在 PR:', list[0].html_url, '#' + list[0].number);
    process.exit(0);
  }
} else {
  console.log('列表查询失败:', listRes.status, (await listRes.text()).slice(0, 300));
}

const body = bodyFile ? fs.readFileSync(bodyFile, 'utf8') : '';
const res = await fetch(`https://api.github.com/repos/${repo}/pulls`, {
  method: 'POST',
  headers,
  body: JSON.stringify({ title, head, base, body }),
});
const txt = await res.text();
console.log('创建 PR 状态码:', res.status);
if (!res.ok) {
  console.log(txt.slice(0, 1200));
  process.exit(1);
}
const pr = JSON.parse(txt);
console.log('PR:', pr.html_url, '#' + pr.number);
