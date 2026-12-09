// 合并 PR（用 git 已保存的凭据；不打印 token）
// 用法: node merge-pr.mjs <owner/repo> <number> [merge|squash|rebase] [title] [message]
import { execFileSync } from 'node:child_process';

const [repo, number, method = 'merge', title, message] = process.argv.slice(2);
if (!repo || !number) {
  console.error('usage: node merge-pr.mjs <owner/repo> <number> [merge|squash|rebase] [title] [message]');
  process.exit(2);
}

const out = execFileSync('git', ['credential', 'fill'], {
  input: 'protocol=https\nhost=github.com\n\n',
  encoding: 'utf8',
});
const token = /^password=(.+)$/m.exec(out)?.[1]?.trim();
if (!token) throw new Error('git credential 里没有 github.com 的 password');

const res = await fetch(`https://api.github.com/repos/${repo}/pulls/${number}/merge`, {
  method: 'PUT',
  headers: {
    authorization: `Bearer ${token}`,
    accept: 'application/vnd.github+json',
    'user-agent': 'dsupdate-merge-pr',
    'content-type': 'application/json',
  },
  body: JSON.stringify({
    merge_method: method,
    ...(title ? { commit_title: title } : {}),
    ...(message ? { commit_message: message } : {}),
  }),
});
const txt = await res.text();
console.log('合并状态码:', res.status);
if (!res.ok) {
  console.log(txt.slice(0, 800));
  process.exit(1);
}
const j = JSON.parse(txt);
console.log('merged =', j.merged, ' sha =', j.sha, ' message =', j.message);
