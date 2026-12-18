// 只检查本地文件，不读私钥、不触发上传。证书公钥摘要取自已有正式版本，见 docs/STATE.md。
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';

const certificate = '7abfdd331d65ffc96677982641b4fbacab5616c39a633c87e6218305bd9a2202';
const { expo } = JSON.parse(readFileSync('app.json', 'utf8'));
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const { versionCode, package: packageName } = expo.android;
assert.equal(version, expo.version, 'app.json 与 package.json 版本不一致');
const gradle = 'android/app/build.gradle';
if (existsSync(gradle)) {
  const content = readFileSync(gradle, 'utf8');
  assert.equal(content.match(/^\s*versionName\s+["']([^"']+)/m)?.[1], version, 'Gradle versionName 不一致');
  assert.equal(Number(content.match(/^\s*versionCode\s+(\d+)/m)?.[1]), versionCode, 'Gradle versionCode 不一致');
}
const apk = resolve(process.argv[2] ?? 'dist/soyo-' + version + '.apk');
const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || 'E:/Android/Sdk';
const builds = join(sdk, 'build-tools');
const latest = readdirSync(builds).filter((v) => /^\d+\.\d+\.\d+$/.test(v))
  .sort((a, b) => b.localeCompare(a, 'en', { numeric: true }))[0];
const tools = join(builds, latest);
const java = process.env.JAVA_HOME || 'E:/Android/jdk17';
const opts = { encoding: 'utf8', windowsHide: true };
const info = execFileSync(join(tools, 'aapt2.exe'), ['dump', 'badging', apk], opts);
assert.equal(info.match(/package: name='([^']+)'/)?.[1], packageName, '应用包名不符');
assert.equal(info.match(/versionName='([^']+)'/)?.[1], version, 'APK 版本名不符');
assert.equal(Number(info.match(/versionCode='(\d+)'/)?.[1]), versionCode, 'APK 版本号不符');
const abis = info.match(/^native-code: (.+)$/m)?.[1].replaceAll("'", '').trim().split(/\s+/);
assert.deepEqual(abis?.sort(), ['arm64-v8a', 'armeabi-v7a'], 'APK 原生架构不符');
const output = execFileSync(join(java, 'bin/java.exe'), [
  '-jar', join(tools, 'lib/apksigner.jar'), 'verify', '--print-certs', apk,
], opts);
const signers = [...output.matchAll(/Signer(?: #\d+|:) certificate SHA-256 digest: ([0-9a-f]{64})/gi)].map((m) => m[1]);
assert.deepEqual([...new Set(signers)], [certificate], 'APK 签名与原版不一致');
const bytes = readFileSync(apk);
console.log(packageName, version, versionCode, abis.join(', '), '签名一致', bytes.length, 'bytes');
console.log('SHA-256', createHash('sha256').update(bytes).digest('hex'));
