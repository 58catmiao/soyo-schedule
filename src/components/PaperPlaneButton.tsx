/**
 * 纸飞机发送按钮。
 *
 * 手感照设计台里的 send-fly：按下整颗压扁、纸飞机往左上蓄力；松手后纸飞机沿弧线
 * 飞走、两条尾迹淡出，胶囊用弹簧收成成功圆、画一笔对勾，停 1.3s 再弹回胶囊。
 *
 * 为什么只用 Animated：整段是一条固定时间线，没有手势驱动的打断，
 * 用 Animated + 几个定时器就够，不必为这一颗按钮引入新的原生动画依赖。
 */
import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { radius, type as t, themedStyles, useTheme } from '../theme';

/**
 * 成功色：theme 里没有「完成」这一档，而且只有这颗按钮用，
 * 所以就近定义成常量，不去改全局 token（改了会牵连其它界面）。
 */
const SUCCESS = '#2F7A4F';

const PILL_W = 146;
const PILL_H = 52;
const FLY_MS = 620;
const HOLD_MS = 1300;
/** 对勾路径长度：dasharray/dashoffset 都按它算，改路径要一起改 */
const CHECK_LEN = 28;

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** 弹簧参数：收得干脆、尾巴不抖；回弹复用同一组，两段手感才一致 */
const SPRING = { stiffness: 260, damping: 22, mass: 1 };

const PRESS_EASE = Easing.bezier(0.3, 0, 0.5, 1);
const FLY_EASE = Easing.bezier(0.22, 0.68, 0.24, 1);

export type PaperPlaneButtonProps = {
  label?: string;
  successLabel?: string;
  onSend?: () => void;
  disabled?: boolean;
};

export function PaperPlaneButton({
  label = '发送',
  successLabel = '已支持',
  onSend,
  disabled = false,
}: PaperPlaneButtonProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  /** 成功态只用来换无障碍标签，视觉全部由动画值负责 */
  const [done, setDone] = useState(false);

  // 下面这些动画值用 useState 而不是 useRef：它们只在渲染里被读（插值），
  // 用 state 的就地初始化可以避免「渲染期间读 ref」这类 lint 误报。
  /** 0→1 表示按下：x/y 分别插到 .94/.91，一条值管两个方向 */
  const [press] = useState(() => new Animated.Value(0));
  /** 纸飞机蓄力：相对图标位往左上偏 2px、微微抬头 */
  const [nudge] = useState(() => new Animated.Value(0));
  const [pillW] = useState(() => new Animated.Value(PILL_W));
  /** 0→1：底色的赭红→成功绿；颜色插值只能走 JS 驱动 */
  const [success] = useState(() => new Animated.Value(0));
  const [content] = useState(() => new Animated.Value(1));
  const [contentShift] = useState(() => new Animated.Value(0));
  /** 复位：纸飞机从左侧低位（-14, 10）缩着回来 */
  const [reveal] = useState(() => new Animated.Value(1));
  /** 0→1 走完整段飞出，位置/旋转/缩放的弧线都从它插值出来 */
  const [fly] = useState(() => new Animated.Value(0));
  const [trail] = useState(() => new Animated.Value(0));
  const [trailDash] = useState(() => new Animated.Value(48));
  const [ringOpacity] = useState(() => new Animated.Value(0));
  const [ringScale] = useState(() => new Animated.Value(0.6));
  const [checkOpacity] = useState(() => new Animated.Value(0));
  const [checkDash] = useState(() => new Animated.Value(CHECK_LEN));

  const busy = useRef(false);
  const reduced = useRef(false);
  const sendRef = useRef(onSend);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    sendRef.current = onSend;
  }, [onSend]);

  // 读系统「减少动效」开关。挂载时取一次，之后跟着系统设置走，
  // 免得用户中途改完还得重启 App 才生效。
  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((on) => {
      if (alive) reduced.current = on;
    });
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (on) => {
      reduced.current = on;
    });
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);

  useEffect(() => {
    const pending = timers.current;
    return () => {
      pending.forEach((id) => clearTimeout(id));
      pending.length = 0;
      [
        press,
        nudge,
        pillW,
        success,
        content,
        contentShift,
        reveal,
        fly,
        trail,
        trailDash,
        ringOpacity,
        ringScale,
        checkOpacity,
        checkDash,
      ].forEach((value) => value.stopAnimation());
    };
  }, [
    press,
    nudge,
    pillW,
    success,
    content,
    contentShift,
    reveal,
    fly,
    trail,
    trailDash,
    ringOpacity,
    ringScale,
    checkOpacity,
    checkDash,
  ]);

  const pressScaleX = press.interpolate({ inputRange: [0, 1], outputRange: [1, 0.94] });
  const pressScaleY = press.interpolate({ inputRange: [0, 1], outputRange: [1, 0.91] });
  const nudgeX = nudge.interpolate({ inputRange: [0, 1], outputRange: [0, -2] });
  const nudgeY = nudge.interpolate({ inputRange: [0, 1], outputRange: [0, -2] });
  const nudgeRotate = nudge.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '8deg'] });

  // 一条时间线跑完飞出：回拉蓄力(16%) → 爬升 → 收小消失。
  // 用多段插值而不是串好几个 timing，是为了让缓动连续、中途不「顿」一下。
  const flyX = fly.interpolate({
    inputRange: [0, 0.16, 0.78, 1],
    outputRange: [0, -5, 94, 128],
  });
  const flyY = fly.interpolate({
    inputRange: [0, 0.16, 0.78, 1],
    outputRange: [0, 3, -58, -78],
  });
  const flyRotate = fly.interpolate({
    inputRange: [0, 0.16, 0.78, 1],
    outputRange: ['0deg', '10deg', '-14deg', '-18deg'],
  });
  const flyScale = fly.interpolate({
    inputRange: [0, 0.16, 0.78, 1],
    outputRange: [1, 0.94, 0.9, 0.6],
  });
  const flyOpacity = fly.interpolate({
    inputRange: [0, 0.72, 1],
    outputRange: [1, 1, 0],
  });

  const revealX = reveal.interpolate({ inputRange: [0, 1], outputRange: [-14, 0] });
  const revealY = reveal.interpolate({ inputRange: [0, 1], outputRange: [10, 0] });
  const revealScale = reveal.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] });
  // 一开始就让它可见：弹簧起点已经收在左下角，再淡入会显得「凭空冒出来」
  const revealOpacity = reveal.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0, 1, 1] });

  const pillBg = success.interpolate({
    inputRange: [0, 1],
    outputRange: [colors.primary, SUCCESS],
  });

  const after = (ms: number, fn: () => void) => {
    timers.current.push(setTimeout(fn, ms));
  };

  const animatePress = (to: number) => {
    Animated.parallel([
      Animated.timing(press, {
        toValue: to,
        duration: 100,
        easing: PRESS_EASE,
        useNativeDriver: false,
      }),
      Animated.timing(nudge, {
        toValue: to,
        duration: 100,
        easing: PRESS_EASE,
        useNativeDriver: false,
      }),
    ]).start();
  };

  const send = () => {
    if (disabled || busy.current) return;

    // 减少动效：不做飞出，也不收圆，按钮就停在待发态；
    // 但「发送」这件事本身还是要交出去，否则用户会以为没点中。
    if (reduced.current) {
      sendRef.current?.();
      return;
    }

    busy.current = true;
    sendRef.current?.();

    // 文字先走，宽度稍后才收：两段错开 160ms，才看得出「先飞出去、再收成圆」
    Animated.timing(content, { toValue: 0, duration: 180, useNativeDriver: false }).start();
    Animated.timing(contentShift, { toValue: -12, duration: 180, useNativeDriver: false }).start();

    Animated.timing(fly, {
      toValue: 1,
      duration: FLY_MS,
      easing: FLY_EASE,
      useNativeDriver: true,
    }).start();

    // 尾迹：先亮起再淡出；dashoffset 往后走，虚线才像被甩在身后
    Animated.sequence([
      Animated.timing(trail, { toValue: 0.9, duration: 130, useNativeDriver: false }),
      Animated.timing(trail, { toValue: 0, duration: 490, useNativeDriver: false }),
    ]).start();
    Animated.timing(trailDash, {
      toValue: -26,
      duration: FLY_MS,
      easing: Easing.out(Easing.quad),
      useNativeDriver: false,
    }).start();

    after(160, () => {
      // 收圆和变色一起走：圆落定时已经是成功色，对勾接上才不突兀
      Animated.parallel([
        Animated.spring(pillW, {
          toValue: PILL_H,
          ...SPRING,
          useNativeDriver: false,
        }),
        Animated.timing(success, { toValue: 1, duration: 460, useNativeDriver: false }),
      ]).start();
    });

    // 飞出结束才落成功态：对勾从 180ms 后开始画，细环同时扩散
    after(FLY_MS, () => {
      setDone(true);
      ringOpacity.setValue(0.5);
      ringScale.setValue(0.6);
      Animated.parallel([
        Animated.timing(checkOpacity, { toValue: 1, duration: 160, useNativeDriver: false }),
        Animated.timing(checkDash, {
          toValue: 0,
          duration: 300,
          delay: 180,
          useNativeDriver: false,
        }),
        Animated.timing(ringOpacity, { toValue: 0, duration: 700, useNativeDriver: false }),
        Animated.timing(ringScale, {
          toValue: 1.6,
          duration: 700,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }),
      ]).start();
    });

    after(FLY_MS + HOLD_MS, () => {
      setDone(false);
      // 对勾退回起点再淡出，下次才能重新「画」一遍
      checkDash.setValue(CHECK_LEN);
      Animated.parallel([
        Animated.spring(pillW, { toValue: PILL_W, ...SPRING, useNativeDriver: false }),
        Animated.timing(success, { toValue: 0, duration: 280, useNativeDriver: false }),
        Animated.timing(checkOpacity, { toValue: 0, duration: 140, useNativeDriver: false }),
        Animated.timing(ringOpacity, { toValue: 0, duration: 120, useNativeDriver: false }),
        Animated.timing(content, {
          toValue: 1,
          duration: 200,
          delay: 180,
          useNativeDriver: false,
        }),
        Animated.timing(contentShift, {
          toValue: 0,
          duration: 220,
          delay: 160,
          useNativeDriver: false,
        }),
      ]).start();

      // 纸飞机复位：先把飞出值清零，再从左侧低位弹回图标位；
      // 清零是瞬时的，所以必须先把它藏起来，否则会看到一次跳变。
      fly.setValue(0);
      reveal.setValue(0);
      Animated.spring(reveal, {
        toValue: 1,
        stiffness: 200,
        damping: 20,
        mass: 1,
        useNativeDriver: true,
      }).start();
      after(600, () => {
        busy.current = false;
      });
    });
  };

  return (
    <Animated.View
      style={[
        styles.stage,
        { transform: [{ scaleX: pressScaleX }, { scaleY: pressScaleY }] },
      ]}
    >
      {/* 尾迹在按钮底层：起点压在图标附近，向右上扫出去 */}
      <Animated.View pointerEvents="none" style={[styles.trail, { opacity: trail }]}>
        <Svg width={128} height={86} viewBox="0 0 128 86">
          <AnimatedPath
            d="M8 76 Q46 52 104 14"
            fill="none"
            stroke={colors.primary}
            strokeWidth={2}
            strokeLinecap="round"
            strokeDasharray={[5, 7]}
            strokeDashoffset={trailDash}
            opacity={0.62}
          />
          <AnimatedPath
            d="M18 82 Q56 60 92 34"
            fill="none"
            stroke={colors.primary}
            strokeWidth={2}
            strokeLinecap="round"
            strokeDasharray={[5, 7]}
            strokeDashoffset={trailDash}
            opacity={0.32}
          />
        </Svg>
      </Animated.View>

      <Animated.View
        style={[styles.pill, { width: pillW, backgroundColor: pillBg }, disabled && styles.pillOff]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={done ? successLabel : label}
          accessibilityState={{ disabled }}
          disabled={disabled}
          onPressIn={() => {
            // 成功态里（弹簧还在收/弹）不再跟着手指压扁，否则圆会一缩一缩
            if (!disabled && !busy.current) animatePress(1);
          }}
          onPressOut={() => animatePress(0)}
          onPress={send}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>

      {/* 内容铺在 stage 上而不是 pill 里：pill 收窄时文字不会跟着漂 */}
      <View pointerEvents="none" style={styles.content}>
        <View style={styles.contentMove}>
          <View style={styles.iconSlot}>
            <Animated.View
              style={[
                styles.planeAbs,
                {
                  opacity: revealOpacity,
                  transform: [
                    { translateX: revealX },
                    { translateY: revealY },
                    { scale: revealScale },
                  ],
                },
              ]}
            >
              <Animated.View
                style={{
                  opacity: flyOpacity,
                  transform: [
                    { translateX: flyX },
                    { translateY: flyY },
                    { rotate: flyRotate },
                    { scale: flyScale },
                  ],
                }}
              >
                <Animated.View
                  style={{
                    transform: [{ translateX: nudgeX }, { translateY: nudgeY }, { rotate: nudgeRotate }],
                  }}
                >
                  <Svg width={20} height={20} viewBox="0 0 24 24">
                    <Path
                      d="M21.4 3.1 2.9 10.5l6.3 2.2 2.2 6.4L21.4 3.1Z"
                      fill="none"
                      stroke={disabled ? colors.inkFaint : colors.onPrimary}
                      strokeWidth={1.7}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <Path
                      d="M9.2 12.7 21.4 3.1"
                      fill="none"
                      stroke={disabled ? colors.inkFaint : colors.onPrimary}
                      strokeWidth={1.7}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </Svg>
                </Animated.View>
              </Animated.View>
            </Animated.View>
          </View>
          {/* 只有文字淡出；图标位留着，整行的宽度才不会在淡出时跳一下 */}
          <Animated.View
            style={{ opacity: content, transform: [{ translateX: contentShift }] }}
          >
            <Text
              style={[styles.label, disabled && styles.labelOff]}
              numberOfLines={1}
              allowFontScaling={false}
            >
              {label}
            </Text>
          </Animated.View>
        </View>
      </View>

      {/* 细环画在胶囊外面：压在前面的 2px 描边才不会被胶囊底色盖掉 */}
      <Animated.View
        pointerEvents="none"
        style={[styles.ring, { opacity: ringOpacity, transform: [{ scale: ringScale }] }]}
      />

      <Animated.View pointerEvents="none" style={[styles.checkWrap, { opacity: checkOpacity }]}>
        <Svg width={24} height={24} viewBox="0 0 24 24">
          <AnimatedPath
            d="M5.5 12.6 10 17l8.5-9.2"
            fill="none"
            stroke={colors.onPrimary}
            strokeWidth={2.6}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={[CHECK_LEN, CHECK_LEN]}
            strokeDashoffset={checkDash}
          />
        </Svg>
      </Animated.View>
    </Animated.View>
  );
}

const useStyles = themedStyles(({ colors }) => StyleSheet.create({
  stage: {
    width: PILL_W,
    height: PILL_H,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: {
    height: PILL_H,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  /** 禁用态压成一块浅线灰，比整颗降透明度更像「不可用」而不是「没加载完」 */
  pillOff: { backgroundColor: colors.line },
  content: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: PILL_W,
    height: PILL_H,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contentMove: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconSlot: { width: 20, height: 20 },
  planeAbs: { position: 'absolute', left: 0, top: 0, width: 20, height: 20 },
  label: {
    fontSize: t.body,
    fontWeight: '600',
    color: colors.onPrimary,
    letterSpacing: 0.3,
  },
  labelOff: { color: colors.inkFaint },
  // 128×86 的画布压在 stage 中间偏左：两条弧线的起点正好落在图标下方
  trail: {
    position: 'absolute',
    left: 55,
    top: -50,
    width: 128,
    height: 86,
  },
  ring: {
    position: 'absolute',
    left: (PILL_W - PILL_H) / 2,
    top: 0,
    width: PILL_H,
    height: PILL_H,
    borderRadius: PILL_H / 2,
    borderWidth: 2,
    borderColor: SUCCESS,
  },
  checkWrap: {
    position: 'absolute',
    left: (PILL_W - 24) / 2,
    top: (PILL_H - 24) / 2,
    width: 24,
    height: 24,
  },
}));
