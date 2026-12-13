/**
 * 赞助的付款入口：一个地址 + 打开它的函数。
 *
 * 为什么单独一层：收款码是作者的**微信个人码**，它的编码不是 URL，没法「点一下就打开」，
 * 只能截图 / 长按扫码。所以这里留一个地址位——填上支付宝收款码链接、爱发电主页之类，
 * 点「去支付」就是正常的跳转支付页；留空则一切照旧退回扫码。换收款方式不用改界面代码。
 */
import { Linking, Platform } from 'react-native';

/**
 * 支付页地址。
 *
 * 填支付宝收款码链接 / 爱发电主页等，填了就走点按支付；留空则退回扫码。
 * 例：'https://afdian.com/a/yourname'
 */
export const SPONSOR_PAY_URL = '';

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
 * 会被浏览器当弹窗拦掉）；原生端先问 canOpenURL 再 openURL。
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

    // 先问能不能打开：没装对应 App 时 canOpenURL 返回 false，比直接 openURL 抛错好收场
    // （安卓 11 起要看 AndroidManifest 里的 <queries>，本项目已声明 https + BROWSABLE）
    const supported = await Linking.canOpenURL(url);
    if (!supported) return 'failed';

    await Linking.openURL(url);
    return 'opened';
  } catch {
    return 'failed';
  }
}
