/**
 * 赞助的付款入口：一个地址 + 打开它的函数。
 *
 * 地址就是作者支付宝收款码里的那串链接（assets/pay-qr-alipay.png 扫码也是同一个地址）。
 * 点「去支付」直接打开支付页；没配地址 / 打不开时界面退回扫码。换收款方式只改这一行。
 */
import { Linking, Platform } from 'react-native';

/** 支付宝收款码链接。改它的时候记得同步 assets/pay-qr-alipay.png。 */
export const SPONSOR_PAY_URL = 'https://qr.alipay.com/fkx17523afucbez8bxb0od1';

export type PayOpenResult =
  /** 支付页已经交给了浏览器 / 对应 App */
  | 'opened'
  /** 没配地址：调用方应该退回二维码 */
  | 'unconfigured'
  /** 配了但打不开：调用方应该就地提示并给扫码入口 */
  | 'failed';

/**
 * 打开支付页。
 *
 * 不抛异常：付款不是关键路径，打不开就退回二维码，别把弹窗崩掉。
 * 网页端用 window.open 开新标签（这里**不能**先 await 任何东西，否则就脱离了点击手势，
 * 会被浏览器当弹窗拦掉）；原生端直接 openURL —— 不先用 canOpenURL 探路，
 * 那个 API 在安卓 11+ 受包可见性限制，可能明明有浏览器却返回 false，把跳转误判成失败。
 */
export async function openPayPage(): Promise<PayOpenResult> {
  const url = SPONSOR_PAY_URL.trim();
  if (url.length === 0) return 'unconfigured';

  try {
    if (Platform.OS === 'web') {
      // 带 noopener/noreferrer：新页面拿不到课表的 window，也带不走来源信息
      window.open(url, '_blank', 'noopener,noreferrer');
      return 'opened';
    }

    await Linking.openURL(url);
    return 'opened';
  } catch {
    return 'failed';
  }
}
