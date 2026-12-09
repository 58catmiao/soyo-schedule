import { useEffect, useRef } from 'react';
import { BackHandler, Platform } from 'react-native';

/**
 * 安卓系统返回键。
 *
 * handler 返回 true 表示这次返回被 App 吃掉（内部导航），返回 false 交回系统（退出）。
 * 弹层自己走 Modal 的 onRequestClose，这里只管页面级导航。
 * 用 ref 兜住 handler：监听只注册一次，不随每次渲染重绑。
 */
export function useAndroidBack(handler: () => boolean) {
  const handlerRef = useRef(handler);

  // 渲染期间不写 ref（react-hooks/refs）：每次渲染后同步最新的一份 handler
  useEffect(() => {
    handlerRef.current = handler;
  }, [handler]);

  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => handlerRef.current());
    return () => sub.remove();
  }, []);
}
