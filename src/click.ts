/**
 * 旋钮转动的「咔哒」声。
 *
 * 网页端用 Web Audio 现场合成一段十几毫秒的短噪声：不占安装包体积、不用等资源加载，
 * 而且拖动本身就是用户手势，音频上下文能直接激活（没手势时浏览器会挂起它）。
 *
 * 原生端没有可用的音频模块（expo-audio / expo-av 都没装，装了也要重新出包），
 * 这里退成一次很短的触感反馈 —— 有总比没有好，等下一轮出包再把真声音补上。
 */
import { Platform, Vibration } from 'react-native';

let ctx: AudioContext | null = null;
let lastAt = 0;

/** 两次咔哒的最小间隔：转得再快也别糊成一片噪音，也省得同一帧连开十几个 buffer */
const MIN_GAP_MS = 24;

/** 跨一格响一下。不抛异常：声音坏了不该把设置页拖崩 */
export function tick(): void {
  const now = Date.now();
  if (now - lastAt < MIN_GAP_MS) return;
  lastAt = now;

  if (Platform.OS !== 'web') {
    try {
      Vibration.vibrate(8);
    } catch {
      // 没有马达（模拟器 / 静音策略）就安静地跳过
    }
    return;
  }

  try {
    playWebClick();
  } catch {
    // 音频被策略挡住、或浏览器不支持 Web Audio：当没这回事
  }
}

function playWebClick(): void {
  const scope = globalThis as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  const Ctor = scope.AudioContext ?? scope.webkitAudioContext;
  if (!Ctor) return;
  if (!ctx) ctx = new Ctor();
  if (ctx.state === 'suspended') void ctx.resume();

  const length = Math.max(1, Math.floor(ctx.sampleRate * 0.014));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  // 指数衰减的短噪声 = 塑料棘轮「嗒」的一下；正弦听着像电子蜂鸣，不像卡位
  for (let i = 0; i < length; i += 1) {
    const k = 1 - i / length;
    data[i] = (Math.random() * 2 - 1) * k * k * k * k;
  }

  const source = ctx.createBufferSource();
  source.buffer = buffer;
  // 高通掉低频，只留清脆的「嗒」
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 1400;
  const gain = ctx.createGain();
  gain.gain.value = 0.09;

  source.connect(hp);
  hp.connect(gain);
  gain.connect(ctx.destination);
  source.start();
}
