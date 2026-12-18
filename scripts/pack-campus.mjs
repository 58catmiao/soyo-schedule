// 可选的素材压缩步骤。应用直接使用仓库中的 JPEG，运行与打包都不需要原图或 FFmpeg。
// node scripts/pack-campus.mjs <原画目录>，输入 6 组同名 PNG，每组含日景和 -night 夜景。
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

if (!process.argv[2]) throw new Error('请指定包含钟楼原画的目录');
const output = new URL('../assets/campus/', import.meta.url);
mkdirSync(output, { recursive: true });

for (const scene of ['spring', 'summer', 'autumn', 'winter', 'midautumn', 'newyear']) {
  for (const name of [scene, scene + '-night']) {
    const input = resolve(process.argv[2], name + '.png');
    for (let q = 4; q <= 15; q++) {
      const data = execFileSync('ffmpeg', [
        '-nostdin', '-loglevel', 'error', '-i', input, '-frames:v', '1',
        '-vf', 'scale=720:240:flags=lanczos', '-pix_fmt', 'yuvj420p',
        '-q:v', String(q), '-c:v', 'mjpeg', '-f', 'image2pipe', 'pipe:1',
      ]);
      if (data.length > 20480) {
        if (q === 15) throw new Error(name + ' 压缩后仍超过 20 KiB，请检查原画');
        continue;
      }
      writeFileSync(new URL(name + '.jpg', output), data);
      console.log(name, data.length, 'bytes');
      break;
    }
  }
}
