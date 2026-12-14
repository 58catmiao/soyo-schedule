// 自动更新的选版 / 备用地址 / 404 判定（纯逻辑，把 fetch 和原生模块换成桩）
const Module = require('module');

let pass = 0;
let fail = 0;
const pending = [];
function check(name, fn) {
  pending.push([name, fn]);
}

let giteeReply = null;
let githubReply = null;
global.fetch = async (url) => {
  const reply = String(url).includes('gitee.com') ? giteeReply : githubReply;
  if (reply instanceof Error) throw reply;
  return {
    status: reply.status ?? 200,
    ok: reply.ok ?? true,
    json: async () => reply.json,
  };
};

const storage = {};
const fakeRN = { Linking: { openURL: async () => true } };
const fakeStorage = {
  __esModule: true,
  default: {
    getItem: async (key) => (key in storage ? storage[key] : null),
    setItem: async (key, value) => {
      storage[key] = value;
    },
  },
};
const origLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === 'react-native') return fakeRN;
  if (request === '@react-native-async-storage/async-storage') return fakeStorage;
  return origLoad.apply(this, arguments);
};
let updater;
try {
  updater = require('../.tmp/updater.js');
} finally {
  Module._load = origLoad;
}

const release = (version, apkUrl) => ({
  tag_name: `v${version}`,
  body: '',
  html_url: `https://example.com/releases/${version}`,
  assets: apkUrl ? [{ name: `soyo-${version}.apk`, browser_download_url: apkUrl }] : [],
});
const notFound = { status: 404, ok: false, json: null };

check('最高版没挂 APK：不拿旧版本的 APK 当备用下载', async () => {
  giteeReply = { json: release('1.9.2') };
  githubReply = { json: release('1.9.1', 'https://github.example/1.9.1.apk') };
  const result = await updater.checkForUpdate('1.0.0');
  if (result.update.version !== '1.9.2') throw new Error(`version=${result.update.version}`);
  if (result.update.apkUrl !== null) throw new Error('apkUrl 应为 null');
  if (result.update.apkMirrors.length !== 0) throw new Error(`镜像里混入了旧版: ${result.update.apkMirrors}`);
  if (updater.apkUrlsOf(result.update).length !== 0) throw new Error('apkUrlsOf 不应有旧版本地址');
});

check('同版本时 Gitee 首选、GitHub 同版 APK 当备用', async () => {
  giteeReply = { json: release('1.9.2', 'https://gitee.example/1.9.2.apk') };
  githubReply = { json: release('1.9.2', 'https://github.example/1.9.2.apk') };
  const result = await updater.checkForUpdate('1.0.0');
  if (result.update.source !== 'gitee') throw new Error(`source=${result.update.source}`);
  if (result.update.apkUrl !== 'https://gitee.example/1.9.2.apk') throw new Error('首选不是 Gitee');
  const urls = updater.apkUrlsOf(result.update);
  if (urls.join(',') !== 'https://gitee.example/1.9.2.apk,https://github.example/1.9.2.apk') {
    throw new Error(`urls=${urls.join(',')}`);
  }
});

check('同版本 Gitee 没 APK：GitHub 同版地址仍可当下载源', async () => {
  giteeReply = { json: release('1.9.2') };
  githubReply = { json: release('1.9.2', 'https://github.example/1.9.2.apk') };
  const result = await updater.checkForUpdate('1.0.0');
  const urls = updater.apkUrlsOf(result.update);
  if (urls.join(',') !== 'https://github.example/1.9.2.apk') throw new Error(`urls=${urls.join(',')}`);
});

check('高版本源不带低版本源的 APK（反向也成立）', async () => {
  giteeReply = { json: release('1.9.2', 'https://gitee.example/1.9.2.apk') };
  githubReply = { json: release('1.9.3', 'https://github.example/1.9.3.apk') };
  const result = await updater.checkForUpdate('1.0.0');
  if (result.update.version !== '1.9.3') throw new Error(`version=${result.update.version}`);
  if (result.update.apkMirrors.length !== 0) throw new Error(`mirrors=${result.update.apkMirrors}`);
});

check('两个源都 404 不能当成「已是最新」', async () => {
  giteeReply = notFound;
  githubReply = notFound;
  let rejected = false;
  try {
    await updater.checkForUpdate('1.0.0');
  } catch {
    rejected = true;
  }
  if (!rejected) throw new Error('两个 404 竟然 resolve 了');
});

check('一个源 404 + 一个源超时 → 抛错（状态是连接失败，不是已是最新）', async () => {
  giteeReply = notFound;
  githubReply = new Error('timeout');
  let rejected = false;
  try {
    await updater.checkForUpdate('1.0.0');
  } catch {
    rejected = true;
  }
  if (!rejected) throw new Error('404 + 超时竟然 resolve 了');
});

check('已是最新时带回来源和版本号', async () => {
  giteeReply = { json: release('1.9.2') };
  githubReply = new Error('timeout');
  const result = await updater.checkForUpdate('1.9.2');
  if (result.update !== null) throw new Error('不该有更新');
  if (result.source !== 'gitee' || result.latest !== '1.9.2') throw new Error(JSON.stringify(result));
});

(async () => {
  for (const [name, fn] of pending) {
    try {
      await fn();
      pass += 1;
      console.log(`  ok   ${name}`);
    } catch (error) {
      fail += 1;
      console.log(`  FAIL ${name}\n       ${error.message}`);
    }
  }
  console.log(`\n${pass} 通过 / ${fail} 失败`);
  process.exit(fail === 0 ? 0 : 1);
})();
