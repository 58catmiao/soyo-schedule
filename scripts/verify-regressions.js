// 1.12.6 的三条回归守卫：
//   1) 赞助「去支付」必须真的有地址可跳，别再是一个空串；
//   2) 回顾「存为图片」必须把图片文件交给系统分享，不是只发一行文本；
//   3) 出包只带 ARM 两种 ABI（x86/x86_64 的 so 白占 36MB）。
const fs = require('fs');
const path = require('path');
const Module = require('module');

const root = path.join(__dirname, '..');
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
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

(async () => {
  const PAY_URL = 'https://qr.alipay.com/fkx17523afucbez8bxb0od1';

  // —— 赞助：openPayPage 的行为（把 react-native 换成桩）——
  const calls = { canOpen: 0, opened: [] };
  let openImpl = async () => {};
  const fakeRN = {
    Platform: { OS: 'android' },
    Linking: {
      canOpenURL: async () => {
        calls.canOpen += 1;
        return false; // 安卓 11+ 包可见性误报：即使它说不行，也该直接试 openURL
      },
      openURL: async (url) => {
        calls.opened.push(url);
        return openImpl(url);
      },
    },
  };
  const origLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (request === 'react-native') return fakeRN;
    return origLoad.apply(this, arguments);
  };
  let sponsor;
  try {
    sponsor = require('../.tmp/sponsor.js');
  } finally {
    Module._load = origLoad;
  }

  eq(sponsor.SPONSOR_PAY_URL, PAY_URL, 'SPONSOR_PAY_URL 就是支付宝收款码链接（不是空串）');
  eq(await sponsor.openPayPage(), 'opened', '安卓：openURL 成功 → opened');
  eq(calls.opened, [PAY_URL], '打开的地址是支付宝付款页');
  eq(calls.canOpen, 0, '不先用 canOpenURL 探路（安卓 11+ 会误报 false）');

  openImpl = async () => {
    throw new Error('no browser');
  };
  eq(await sponsor.openPayPage(), 'failed', 'openURL 抛错 → failed（界面退回二维码）');
  openImpl = async () => {};

  fakeRN.Platform.OS = 'web';
  const opened = [];
  global.window = {
    open: (...args) => {
      opened.push(args);
      return null;
    },
  };
  eq(await sponsor.openPayPage(), 'opened', '网页：window.open 新标签');
  eq(opened, [[PAY_URL, '_blank', 'noopener,noreferrer']], '新标签带 noopener,noreferrer');
  delete global.window;

  const sheet = read('src/components/SponsorSheet.tsx');
  eq(/微信/.test(sheet), false, '赞助弹层不再留微信收款码的旧文案');
  eq(sheet.includes('支付宝收款码'), true, '二维码说明改成支付宝');
  eq(fs.existsSync(path.join(root, 'assets/pay-qr-alipay.png')), true, '收款码图还在');

  // —— 回顾导出：必须是 expo-sharing 分享 PNG 文件 ——
  const recap = read('src/screens/RecapScreen.tsx');
  eq(recap.includes('Sharing.shareAsync('), true, '存为图片走 expo-sharing.shareAsync');
  eq(recap.includes('expo-sharing'), true, '引入了 expo-sharing');
  eq(/Share\s*\.\s*share\s*\(/.test(recap), false, '不再用只能发文本的 Share.share');
  eq(recap.includes("mimeType: 'image/png'"), true, '分享的 MIME 是 image/png');
  eq(recap.includes('temp.delete()'), true, 'captureRef 的临时文件复制后删掉（不堆缓存）');
  eq(JSON.parse(read('package.json')).dependencies['expo-sharing'] !== undefined, true, 'package.json 声明了 expo-sharing');

  // —— ABI 裁剪插件：读出来只留两种 ARM 架构 ——
  const plugin = require(path.join(root, 'plugins/withArmOnlyAbis.js'));
  const cfg = plugin({ name: 'soyo', slug: 'soyo', mods: { android: {} }, android: {} });
  const out = await cfg.mods.android.gradleProperties({
    modRequest: { projectRoot: root },
    modResults: [
      { type: 'comment', value: '# x' },
      { type: 'property', key: 'reactNativeArchitectures', value: 'armeabi-v7a,arm64-v8a,x86,x86_64' },
      { type: 'property', key: 'other', value: 'keep' },
    ],
  });
  const abis = out.modResults.filter((i) => i.type === 'property' && i.key === 'reactNativeArchitectures');
  eq(abis.length, 1, 'reactNativeArchitectures 只留一条');
  eq(abis[0] && abis[0].value, 'arm64-v8a,armeabi-v7a', '只打 arm64-v8a + armeabi-v7a');
  eq(out.modResults.some((i) => i.type === 'property' && i.key === 'other'), true, '不碰别的 gradle 属性');
  const appJson = JSON.parse(read('app.json'));
  eq(appJson.expo.plugins.includes('./plugins/withArmOnlyAbis'), true, 'app.json 注册了 ABI 裁剪插件');

  console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
  process.exit(fail === 0 ? 0 : 1);
})();
