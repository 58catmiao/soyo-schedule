import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { themedStyles } from '../theme';

export type Tab = 'week' | 'todos' | 'settings';

const ITEMS: { key: Tab; label: string }[] = [
  { key: 'week', label: '课表' },
  { key: 'todos', label: '待办' },
  { key: 'settings', label: '设置' },
];

const PAD = 5;
const BAR_H = 58;
const THUMB_H = 48;

/**
 * 底部三个入口 —— 液态分段栏。
 *
 * 手感取自设计台动效组件「液态分段栏」（liquid-segment）：毛玻璃滑块跳格时
 * 先沿滑动方向拉伸（跨一格 1.14、跨两格 1.24，135ms），再用弹簧过冲落位；
 * 轨道本身是一整块毛玻璃浮层，选中格子的字用赭红加深。
 * 原组件是网页实现，这里用 Animated 重写，颜色换成本设计的变量。
 *
 * 滑块位置以「第几格」为单位（不是像素），宽度变了也能自己对齐；
 * 拉伸用 sequence 收尾，不会因为 effect 重跑把滑块留在拉长的状态。
 */
export function TabBar({ value, onChange }: { value: Tab; onChange: (tab: Tab) => void }) {
  const styles = useStyles();
  const [width, setWidth] = useState(0);
  const index = Math.max(
    0,
    ITEMS.findIndex((item) => item.key === value)
  );
  const itemW = width > 0 ? (width - PAD * 2) / ITEMS.length : 0;

  const [pos] = useState(() => new Animated.Value(index));
  const [sx] = useState(() => new Animated.Value(1));
  const [sy] = useState(() => new Animated.Value(1));
  const prevIndex = useRef(index);

  useEffect(() => {
    if (!itemW) return;
    const span = Math.abs(index - prevIndex.current);
    prevIndex.current = index;

    // 落位：认的是「第几格」，宽度怎么变都不会错位
    Animated.spring(pos, {
      toValue: index,
      useNativeDriver: false,
      stiffness: 120,
      damping: 14,
      mass: 1,
    }).start();

    if (span === 0) {
      // 只是换宽度（转屏、窗口拉伸）：把可能残留的拉伸收回去
      Animated.parallel([
        Animated.spring(sx, { toValue: 1, useNativeDriver: false, stiffness: 200, damping: 16 }),
        Animated.spring(sy, { toValue: 1, useNativeDriver: false, stiffness: 200, damping: 16 }),
      ]).start();
      return;
    }

    // 跨得越远，拉伸得越明显；先拉出去，再弹回来
    const stretchX = span > 1 ? 1.24 : 1.14;
    const squashY = span > 1 ? 0.87 : 0.91;
    Animated.parallel([
      Animated.sequence([
        Animated.timing(sx, { toValue: stretchX, duration: 90, useNativeDriver: false }),
        Animated.delay(45),
        Animated.spring(sx, { toValue: 1, useNativeDriver: false, stiffness: 200, damping: 12 }),
      ]),
      Animated.sequence([
        Animated.timing(sy, { toValue: squashY, duration: 90, useNativeDriver: false }),
        Animated.delay(45),
        Animated.spring(sy, { toValue: 1, useNativeDriver: false, stiffness: 200, damping: 12 }),
      ]),
    ]).start();
  }, [index, itemW, pos, sx, sy]);

  const translateX =
    itemW > 0
      ? pos.interpolate({
          inputRange: [0, ITEMS.length - 1],
          outputRange: [0, (ITEMS.length - 1) * itemW],
        })
      : 0;

  return (
    <View
      style={styles.wrap}
      onLayout={(e) => {
        const w = Math.round(e.nativeEvent.layout.width);
        if (w > 0 && w !== width) setWidth(w);
      }}
    >
      {itemW > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.thumb,
            {
              width: itemW,
              transform: [{ translateX }, { scaleX: sx }, { scaleY: sy }],
            },
          ]}
        >
          <View style={styles.thumbShine} />
        </Animated.View>
      ) : null}

      {ITEMS.map((item) => {
        const active = item.key === value;
        return (
          <Pressable
            key={item.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={item.label}
            onPress={() => onChange(item.key)}
            hitSlop={{ top: 6, bottom: 6 }}
            style={({ pressed }) => [styles.item, pressed && styles.pressed]}
          >
            <Text style={[styles.label, active && styles.labelActive]}>{item.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = themedStyles(({ colors, dark, glassFloat }) => StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    height: BAR_H,
    borderRadius: 22,
    paddingHorizontal: PAD,
    overflow: 'hidden',
    ...glassFloat,
    // 轨道比滑块略暗一点，白色滑块才浮得起来
    backgroundColor: colors.track,
  },
  thumb: {
    position: 'absolute',
    left: PAD,
    top: PAD,
    height: THUMB_H,
    borderRadius: 17,
    backgroundColor: dark ? colors.line : '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.glassEdge,
    shadowColor: '#10151C',
    shadowOpacity: 0.14,
    shadowRadius: 9,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  /** 滑块顶上那一道镜面高光 */
  thumbShine: {
    position: 'absolute',
    left: 16,
    right: 16,
    top: 3,
    height: 1,
    borderRadius: 99,
    backgroundColor: dark ? colors.line : 'rgba(255,255,255,0.85)',
  },
  item: {
    flex: 1,
    height: THUMB_H,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontSize: 12.5, color: colors.inkSoft, fontWeight: '500' },
  labelActive: { color: colors.primaryInk, fontWeight: '700' },
  pressed: { opacity: 0.72 },
}));
