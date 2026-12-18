import { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { radius, shadow, themedStyles, useTheme } from '../theme';

/**
 * 荧光笔标注卡（手绘质感）。
 *
 * 动效改写自设计台的 motion/marker-highlight（纯 CSS 版）：按住卡片先压到 0.965，
 * 松手弹回并重画——第一行的关键词被一支微斜的暖琥珀笔刷从左到右刷亮（640ms，
 * 起笔 140ms），刷到一半（起笔后 500ms）第二行关键词下方用 stroke-dashoffset
 * 一笔画出微颤的手绘波浪线（580ms）。减少动效时直接呈现画完的样子。
 */

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** 手绘波浪线：三段不等长的起伏，末笔轻轻回勾 */
const WAVE = 'M2 7.8 C12 2.2, 20 10.6, 31 5.6 C42 1.4, 51 10.8, 63 5.2 C72 1.8, 79 8.4, 86 4.2';
const WAVE_ECHO = 'M6 9.6 C18 5.2, 27 11.4, 40 7.2 C53 3.6, 65 10.8, 82 6.8';

export interface MarkerRow {
  /** 关键词前面的引语 */
  before: string;
  /** 关键词：被笔刷或波浪线标住的那个词 */
  word: string;
  /** 关键词后面的尾巴 */
  after?: string;
  /** brush 用笔刷刷亮（默认），wave 在下面画波浪线 */
  mark?: 'brush' | 'wave';
}

interface Props {
  rows: MarkerRow[];
  /** 卡片下方的小字说明，可以不传 */
  caption?: string;
}

export function MarkerHighlight({ rows, caption }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [brush] = useState(() => new Animated.Value(0));
  const [ink] = useState(() => new Animated.Value(120));
  const [press] = useState(() => new Animated.Value(1));
  const [round, setRound] = useState(0);

  useEffect(() => {
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduce) => {
        if (cancelled) return;
        if (reduce) {
          brush.setValue(1);
          ink.setValue(0);
          return;
        }
        brush.setValue(0);
        ink.setValue(120);
        Animated.sequence([
          Animated.delay(140),
          Animated.timing(brush, {
            toValue: 1,
            duration: 640,
            easing: Easing.bezier(0.22, 0.84, 0.26, 1),
            useNativeDriver: true,
          }),
        ]).start();
        // 网页端那条波浪线是静态画好的（见下面 WebShape 的说明），这个值没人读，就别空转
        if (Platform.OS !== 'web') {
          Animated.sequence([
            Animated.delay(640),
            Animated.timing(ink, {
              toValue: 0,
              duration: 580,
              easing: Easing.bezier(0.28, 0.82, 0.28, 1),
              useNativeDriver: false,
            }),
          ]).start();
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [round, brush, ink]);

  const redraw = () => {
    Animated.sequence([
      Animated.timing(press, { toValue: 0.965, duration: 100, useNativeDriver: true }),
      Animated.spring(press, {
        toValue: 1,
        stiffness: 380,
        damping: 18,
        mass: 1,
        useNativeDriver: true,
      }),
    ]).start();
    setRound((n) => n + 1);
  };

  // 这张卡在回顾封面上是「一段统计 + 点一下重画」。标签照实际内容念出来；
  // 只写「重画标注」既没交代读到的是什么，听上去也像一个纯装饰的按钮。
  const readout = rows.map((row) => `${row.before}${row.word}${row.after ?? ''}`).join('，');

  return (
    <Pressable
      onPress={redraw}
      accessibilityRole="button"
      accessibilityLabel={readout || '这学期的统计'}
      accessibilityHint="点按重画一次荧光笔标注"
    >
      <Animated.View style={[styles.card, { transform: [{ scale: press }] }]}>
        {rows.map((row, index) => (
          <View key={`${row.word}-${index}`} style={styles.line}>
            <Text style={styles.piece}>{row.before}</Text>
            <View style={styles.markWrap}>
              {row.mark === 'wave' ? (
                <View style={styles.waveWrap} pointerEvents="none">
                  <Svg width="100%" height={11} viewBox="0 0 88 12" preserveAspectRatio="none">
                    <Path
                      d={WAVE_ECHO}
                      fill="none"
                      stroke={colors.primary}
                      strokeWidth={1.4}
                      strokeLinecap="round"
                      opacity={0.42}
                    />
                    {/*
                      网页端不挂 AnimatedPath：react-native-svg 15.16.0 在浏览器里给
                      Animated 包过的 Path 设 strokeDashoffset 会从 WebShape.js:74 抛错
                      （封面照样显示，但控制台一片红）。波浪线本来就是「一笔画完」，
                      网页端直接给画完的样子，原生端才用 dashoffset 动画。
                    */}
                    {Platform.OS === 'web' ? (
                      <Path
                        d={WAVE}
                        fill="none"
                        stroke={colors.primary}
                        strokeWidth={2.7}
                        strokeLinecap="round"
                        strokeDasharray={120}
                        strokeDashoffset={0}
                      />
                    ) : (
                      <AnimatedPath
                        d={WAVE}
                        fill="none"
                        stroke={colors.primary}
                        strokeWidth={2.7}
                        strokeLinecap="round"
                        strokeDasharray={120}
                        strokeDashoffset={ink}
                      />
                    )}
                  </Svg>
                </View>
              ) : (
                <Animated.View
                  style={[
                    styles.stroke,
                    { transform: [{ rotate: '-1.2deg' }, { scaleX: brush }] },
                  ]}
                >
                  <View style={styles.strokeEcho} />
                </Animated.View>
              )}
              <Text style={[styles.piece, styles.word]}>{row.word}</Text>
            </View>
            {row.after ? <Text style={styles.piece}>{row.after}</Text> : null}
          </View>
        ))}
        {caption ? <Text style={styles.caption}>{caption}</Text> : null}
      </Animated.View>
    </Pressable>
  );
}

const useStyles = themedStyles(({ colors }) => StyleSheet.create({
  card: {
    alignSelf: 'stretch',
    paddingVertical: 18,
    paddingHorizontal: 22,
    borderRadius: radius.sheet,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    gap: 10,
    ...shadow.soft,
  },
  line: { flexDirection: 'row', alignItems: 'baseline' },
  piece: {
    fontSize: 17,
    lineHeight: 26,
    fontWeight: '600',
    color: colors.ink,
    letterSpacing: 0.3,
  },
  word: { fontWeight: '700' },
  markWrap: { paddingHorizontal: 3, marginHorizontal: 2 },
  /** 笔触：从左边起笔，微斜、圆头，压在字后面 */
  stroke: {
    position: 'absolute',
    left: -2,
    right: -2,
    bottom: 2,
    height: '76%',
    borderRadius: 6,
    backgroundColor: colors.marker,
    transformOrigin: '0% 60%',
  },
  strokeEcho: {
    position: 'absolute',
    left: 2,
    right: 1,
    bottom: 2,
    height: '46%',
    borderRadius: 4,
    backgroundColor: colors.markerDeep,
  },
  waveWrap: { position: 'absolute', left: -4, right: -4, bottom: -7, height: 11 },
  caption: { fontSize: 12.5, lineHeight: 18, color: colors.inkFaint },
}));
