#!/usr/bin/env node
/**
 * 把当前版本的 APK 发到 Gitee 的发行版里（国内下载源）。
 *
 * 用法：
 *   $env:GITEE_TOKEN = '你的 Gitee 私人令牌'      # 需要 projects 权限
 *   node scripts/publish-gitee.mjs              # 默认发 app.json 里的版本
 *   node scripts/publish-gitee.mjs --apk dist/soyo-1.11.0.apk --notes out/release-notes-1.11.0.txt
 *   node scripts/publish-gitee.mjs --dry-run    # 只打印要做什么
 *
 * GITEE_REPO 默认和 GitHub 同名（58catmiao/soyo-schedule），可用环境变量覆盖。
 * 令牌只从环境变量读，不落盘、不打印。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const API = 'https://gitee.com/api/v5';
const DEFAULT_REPO = 'catmiao58/soyo-schedule';

function arg(name, fallback = null) {
  const index = process.argv.indexOf(`--${name}`);
  if (index < 0) return fallback;
  const value = process.argv[index + 1];
  return value && !value.startsWith('--') ? value : true;
}

const dryRun = Boolean(arg('dry-run', false));
const repo = process.env.GITEE_REPO || DEFAULT_REPO;

/** 令牌可以放环境变量，也可以放 .env.local（已在 .gitignore 里，不会进仓库） */
function localToken() {
  const file = path.join(ROOT, '.env.local');
  if (!fs.existsSync(file)) return '';
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*GITEE_TOKEN\s*=\s*(.+?)\s*$/);
    if (match) return match[1].replace(/^['"]|['"]$/g, '');
  }
  return '';
}

const token = process.env.GITEE_TOKEN || localToken();
const appJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8'));
const version = appJson.expo?.version;
if (!version) throw new Error('app.json 里没有 expo.version');

const tag = `v${version}`;
const apkPath = path.resolve(ROOT, arg('apk', `dist/soyo-${version}.apk`));
const notesPath = path.resolve(ROOT, arg('notes', `out/release-notes-${version}.txt`));
const title = arg('title', `soyo ${version}`);

if (!fs.existsSync(apkPath)) {
  throw new Error(`找不到 APK：${apkPath}\n先跑一次 assembleRelease，或改 --apk 指到别处。`);
}
const apkSize = fs.statSync(apkPath).size;
if (apkSize > 100 * 1024 * 1024) {
  throw new Error(`APK 有 ${(apkSize / 1024 / 1024).toFixed(1)} MB，超过 Gitee 单附件 100MB 上限。`);
}
const notes = fs.existsSync(notesPath) ? fs.readFileSync(notesPath, 'utf8') : `soyo ${version}`;

console.log(`仓库   ${repo}`);
console.log(`版本   ${version}（tag ${tag}）`);
console.log(`APK    ${path.relative(ROOT, apkPath)} · ${(apkSize / 1024 / 1024).toFixed(1)} MB`);
console.log(`说明   ${path.relative(ROOT, notesPath)} · ${notes.length} 字`);

async function api(pathname, init = {}) {
  const response = await fetch(`${API}${pathname}`, init);
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!response.ok) {
    const detail = typeof data === 'string' ? data : JSON.stringify(data);
    throw new Error(`${init.method ?? 'GET'} ${pathname} → ${response.status} ${detail.slice(0, 300)}`);
  }
  return data;
}

/** 已经有同 tag 的发行版就复用，避免重复发布时报错 */
async function findRelease() {
  try {
    return await api(`/repos/${repo}/releases/tags/${tag}`);
  } catch {
    return null;
  }
}

async function main() {
  if (dryRun) {
    console.log('\n[dry-run] 会创建发行版并上传 APK，什么都没做。');
    return;
  }
  if (!token) {
    throw new Error(
      '没有令牌。二选一：\n' +
        '  1) $env:GITEE_TOKEN = "..."（只对当前窗口生效）\n' +
        '  2) 在项目根目录建 .env.local，写一行 GITEE_TOKEN=...（已被 .gitignore 忽略）\n' +
        '令牌在 Gitee「设置 → 私人令牌」生成，勾 projects 权限。'
    );
  }

  let release = await findRelease();
  if (release) {
    console.log(`\n发行版 ${tag} 已存在（id ${release.id}），直接补传附件。`);
  } else {
    release = await api(`/repos/${repo}/releases`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        access_token: token,
        tag_name: tag,
        name: title,
        body: notes,
        target_commitish: 'master',
        prerelease: false,
      }),
    });
    console.log(`\n已创建发行版 ${tag}（id ${release.id}）`);
  }

  const existing = (release.assets ?? []).find((asset) =>
    String(asset.name ?? '').toLowerCase().endsWith('.apk')
  );
  if (existing) {
    console.log(`附件已存在：${existing.browser_download_url}`);
    return;
  }

  const form = new FormData();
  form.append('access_token', token);
  form.append('file', new Blob([fs.readFileSync(apkPath)]), path.basename(apkPath));
  const asset = await api(`/repos/${repo}/releases/${release.id}/attach_files`, {
    method: 'POST',
    body: form,
  });

  console.log('\n上传完成：');
  console.log(`  下载地址  ${asset?.browser_download_url ?? '(接口没返回地址，去网页看一眼)'}`);
  console.log(`  发行版页  https://gitee.com/${repo}/releases/tag/${tag}`);
  console.log('\n客户端会在下次检查更新时优先用这个地址。');
}

main().catch((error) => {
  console.error(`\n失败：${error.message}`);
  process.exitCode = 1;
});
