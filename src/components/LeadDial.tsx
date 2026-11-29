import { useCallback, useEffect, useRef, useState, type ElementRef } from 'react';
import { Animated, PanResponder, StyleSheet, Text, View } from 'react-native';
import { colors, type as t } from '../theme';

/**
 * 课前提醒的提前量旋钮。
 *
 * 手感取自设计台动效组件「咔哒旋钮」（dial-knob）：按住拖动 → 角度 → 按格吸附，
 * 每跨一格旋钮轻轻缩一下、对应刻度亮起，松手弹簧落到最近一格。
 * 原组件是网页实现，这里用 Animated + PanResponder 重写，颜色换成本设计的变量，
 * 刻度也换成 soyo 自己的 25 档提前量。
 *
 * 档位：0–60 分钟每 5 分钟一档，之后每 15 分钟一档，最多 240 —— 一共 25 格，
 * 正好铺满 -135° 到 135°。
 */
const VALUES = [
  0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 75, 90, 105, 120, 135, 150, 165, 180, 195,
  210, 225, 240,
];
const STEPS = VALUES.length - 1;
const A0 = -135;
const A1 = 135;
const BOX = 176;
const KNOB = 116;
const CENTER = BOX / 2;
const TICK_R = BOX / 2 - 7;

const angleOfIndex = (index: number) => A0 + ((A1 - A0) * index) / STEPS;

export function LeadDial({
  value,
  onChange,
}: {
  /** 当前提前量（分钟） */
  value: number;
  /** 松手后才回调，拖动过程不写存储、不重排通知 */
  onChange: (minutes: number) => void;
}) {
  const nearestIndex = useCallback((minutes: number) => {
    let best = 0;
    for (let i = 1; i < VALUES.length; i += 1) {
      if (Math.abs(VALUES[i] - minutes) < Math.abs(VALUES[best] - minutes)) best = i;
    }
    return best;
  }, []);

  const [index, setIndex] = useState(() => nearestIndex(value));
  const indexRef = useRef(index);
  const onChangeRef = useRef(onChange);

  /** 转过多少度：直接给 Animated 用，不必每帧 setState */
  const [deg] = useState(() => new Animated.Value(angleOfIndex(nearestIndex(value))));
  const degRef = useRef(angleOfIndex(nearestIndex(value)));
  const [scale] = useState(() => new Animated.Value(1));
  const [numY] = useState(() => new Animated.Value(0));
  const [numOpacity] = useState(() => new Animated.Value(1));
  const pushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const boxRef = useRef<ElementRef<typeof View>>(null);
  const centerRef = useRef<{ x: number; y: number } | null>(null);
  const dragRef = useRef<{ angle: number; base: number } | null>(null);

  useEffect(() => {
    indexRef.current = index;
  }, [index]);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  // 外面改了值（比如从存储读回来）就同步过去
  useEffect(() => {
    const next = nearestIndex(value);
    if (next === indexRef.current) return;
    const target = angleOfIndex(next);
    setIndex(next);
    indexRef.current = next;
    degRef.current = target;
    Animated.spring(deg, {
      toValue: target,
      useNativeDriver: false,
      stiffness: 150,
      damping: 15,
      mass: 1,
    }).start();
  }, [value, deg, nearestIndex]);

  const setDeg = useCallback(
    (next: number) => {
      degRef.current = next;
      deg.setValue(next);
    },
    [deg]
  );

  const paintValue = useCallback(
    (nextIndex: number) => {
      if (nextIndex === indexRef.current) return;
      const dir = nextIndex > indexRef.current ? 1 : -1;
      indexRef.current = nextIndex;
      setIndex(nextIndex);
      // 换数字时上下轻微位移一下
      numY.setValue(dir * 8);
      numOpacity.setValue(0.35);
      Animated.parallel([
        Animated.timing(numY, { toValue: 0, duration: 180, useNativeDriver: false }),
        Animated.timing(numOpacity, { toValue: 1, duration: 180, useNativeDriver: false }),
      ]).start();
      // 每跨一格，旋钮轻轻缩一下
      if (pushTimer.current) clearTimeout(pushTimer.current);
      Animated.timing(scale, { toValue: 0.965, duration: 70, useNativeDriver: false }).start(() => {
        Animated.spring(scale, {
          toValue: 1,
          useNativeDriver: false,
          stiffness: 220,
          damping: 12,
        }).start();
      });
    },
    [numOpacity, numY, scale]
  );

  const lockCenter = useCallback(() => {
    boxRef.current?.measureInWindow((x, y, w, h) => {
      centerRef.current = { x: x + w / 2, y: y + h / 2 };
    });
  }, []);

  const angleAt = useCallback((x: number, y: number) => {
    const c = centerRef.current;
    if (!c) return 0;
    return (Math.atan2(x - c.x, -(y - c.y)) * 180) / Math.PI;
  }, []);

  // PanResponder 的手势回调只在拖动时执行，不会在渲染期读 ref；
  // 这里把对象建一次（useState 的惰性初始值），避免每次渲染都新建一组手势。
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (_e, g) => {
        lockCenter();
        dragRef.current = { angle: angleAt(g.x0, g.y0), base: degRef.current };
      },
      onPanResponderMove: (_e, g) => {
        const drag = dragRef.current;
        if (!drag) return;
        let d = angleAt(g.moveX, g.moveY) - drag.angle;
        if (d > 180) d -= 360;
        if (d < -180) d += 360;
        drag.angle += d;
        drag.base = Math.max(A0 - 8, Math.min(A1 + 8, drag.base + d));
        // 越界有阻尼；格子之间轻微吸附，手感像有棘轮
        const raw = Math.max(A0, Math.min(A1, drag.base));
        const stepAngle = (A1 - A0) / STEPS;
        const near = angleOfIndex(Math.round((raw - A0) / stepAngle));
        const shown =
          raw + (near - raw) * 0.35 + (Math.max(A0 - 8, Math.min(A1 + 8, drag.base)) - raw) * 0.3;
        setDeg(shown);
        paintValue(Math.round((raw - A0) / stepAngle));
      },
      onPanResponderRelease: () => {
        const drag = dragRef.current;
        dragRef.current = null;
        if (!drag) return;
        const stepAngle = (A1 - A0) / STEPS;
        const landed = Math.round((Math.max(A0, Math.min(A1, degRef.current)) - A0) / stepAngle);
        const target = angleOfIndex(landed);
        Animated.spring(deg, {
          toValue: target,
          useNativeDriver: false,
          stiffness: 150,
          damping: 15,
          mass: 1,
        }).start();
        degRef.current = target;
        paintValue(landed);
        onChangeRef.current(VALUES[landed]);
      },
      onPanResponderTerminate: () => {
        dragRef.current = null;
      },
    })
  );

  const rotate = deg.interpolate({ inputRange: [-180, 180], outputRange: ['-180deg', '180deg'] });
  const minutes = VALUES[index];

  const step = (dir: -1 | 1) => {
    const next = Math.max(0, Math.min(STEPS, indexRef.current + dir));
    if (next === indexRef.current) return;
    const target = angleOfIndex(next);
    degRef.current = target;
    Animated.spring(deg, {
      toValue: target,
      useNativeDriver: false,
      stiffness: 150,
      damping: 15,
      mass: 1,
    }).start();
    paintValue(next);
    onChangeRef.current(VALUES[next]);
  };

  return (
    <View style={styles.wrap}>
      <View
        ref={boxRef}
        style={styles.box}
        onLayout={lockCenter}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="课前提醒提前量"
        accessibilityValue={{ min: 0, max: 240, now: minutes, text: labelOf(minutes) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === 'increment') step(1);
          else if (e.nativeEvent.actionName === 'decrement') step(-1);
        }}
        {...pan.panHandlers}
      >
        {VALUES.map((_, i) => {
          const angle = angleOfIndex(i);
          const rad = (angle * Math.PI) / 180;
          const on = i <= index;
          const cur = i === index;
          return (
            <View
              key={i}
              style={[
                styles.tick,
                {
                  height: cur ? 13 : 7,
                  top: CENTER - Math.cos(rad) * TICK_R - (cur ? 6.5 : 3.5),
                  left: CENTER + Math.sin(rad) * TICK_R - 1,
                  backgroundColor: on ? colors.primaryInk : colors.inkFaint,
                  opacity: on ? 1 : 0.4,
                  transform: [{ rotate: `${angle}deg` }],
                },
              ]}
            />
          );
        })}

        <Animated.View style={[styles.knob, { transform: [{ rotate }, { scale }] }]}>
          <View style={styles.knobRing} />
          <View style={styles.knobRingInner} />
          <View style={styles.knobDot} />
        </Animated.View>

        <View style={styles.readout} pointerEvents="none">
          <Animated.Text
            style={[styles.num, { opacity: numOpacity, transform: [{ translateY: numY }] }]}
          >
            {minutes}
          </Animated.Text>
          <Text style={styles.unit}>{minutes === 0 ? '上课时' : '分钟前'}</Text>
        </View>
      </View>
      <Text style={styles.hint}>按住旋钮拖动调整 · 一次一格</Text>
    </View>
  );
}

function labelOf(minutes: number): string {
  return minutes === 0 ? '上课时' : `提前 ${minutes} 分钟`;
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', marginTop: 12 },
  box: {
    width: BOX,
    height: BOX,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tick: {
    position: 'absolute',
    width: 2,
    borderRadius: 1,
  },
  knob: {
    width: KNOB,
    height: KNOB,
    borderRadius: KNOB / 2,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.glassEdge,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#10151C',
    shadowOpacity: 0.16,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  knobRing: {
    position: 'absolute',
    top: 9,
    left: 9,
    right: 9,
    bottom: 9,
    borderRadius: KNOB / 2,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  knobRingInner: {
    position: 'absolute',
    top: 24,
    left: 24,
    right: 24,
    bottom: 24,
    borderRadius: KNOB / 2,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(16,21,28,0.06)',
  },
  knobDot: {
    position: 'absolute',
    top: 11,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.primary,
  },
  readout: { position: 'absolute', alignItems: 'center' },
  num: {
    fontSize: 26,
    lineHeight: 30,
    fontWeight: '600',
    color: colors.ink,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.5,
  },
  unit: { fontSize: t.micro, fontWeight: '600', color: colors.inkSoft, marginTop: 1 },
  hint: { marginTop: 6, fontSize: t.micro, color: colors.inkFaint },
});
