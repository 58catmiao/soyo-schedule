import { memo, useId } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import type { Campus } from '../campus';
import type { TermPhase } from '../skin';

/** 原画宽高比为 3:1，钟楼在横向 80% 处。把右边固定住，左边的留白按容器宽度裁切。 */
export function CampusPicture({ campus }: { campus: Campus }) {
  return (
    <View style={styles.panorama} pointerEvents="none">
      <Image source={campus.image} accessible={false} fadeDuration={0} style={styles.image} />
    </View>
  );
}

/** 文字和按钮先占宽度，剩下的位置才绘制插画。小屏缩小画面，横屏限制最大尺寸。 */
export const CampusScene = memo(function CampusScene({
  campus, compact = false,
}: { campus: Campus; compact?: boolean }) {
  // 三个页签可同时挂载，Web 的渐变 id 不能共用。
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const paper = campus.paper;
  return (
    <View style={[styles.slot, !compact && styles.weekSlot]} pointerEvents="none" accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      <View style={[styles.frame, compact && styles.compact]}>
        <CampusPicture campus={campus} />
        <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
          <Defs>
            <LinearGradient id={'edge' + id} x1="0%" y1="0%" x2="100%" y2="0%">
              <Stop offset="0" stopColor={paper} />
              <Stop offset="0.22" stopColor={paper} stopOpacity={0} />
              <Stop offset="0.88" stopColor={paper} stopOpacity={0} />
              <Stop offset="1" stopColor={paper} stopOpacity={compact ? 1 : 0} />
            </LinearGradient>
            <LinearGradient id={'wash' + id} x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0" stopColor={paper} />
              <Stop offset="0.21" stopColor={paper} />
              <Stop offset="0.33" stopColor={paper} stopOpacity={0} />
              <Stop offset="0.84" stopColor={paper} stopOpacity={0} />
              <Stop offset="1" stopColor={paper} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill={'url(#edge' + id + ')'} />
          <Rect width="100%" height="100%" fill={'url(#wash' + id + ')'} />
        </Svg>
      </View>
    </View>
  );
});

// 跟随学期的页眉小图案，保留按钮的点击区，节日只展示灯笼或满月。
export const TermAccent = memo(function TermAccent({ phase }: { phase: TermPhase | null }) {
  if (!phase) return null;
  return (
    <View style={styles.accent} pointerEvents="none" accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      <Svg width="100%" height={24} viewBox="0 0 42 24">
        {phase === 'start' ? (
          <>
            <Path d="M1 18Q13 22 12 16C11 12 4 19 19 15" fill="none" stroke="#D88150"
              strokeDasharray="2 2" strokeWidth={1.2} strokeLinecap="round" />
            <Path d="M14 10L39 3 28 20 24 15 20 18 20 13Z" fill="#F69661" />
            <Path d="M20 13L39 3 23 15 20 18Z" fill="#B64B30" />
            <Path d="M14 10L39 3 20 13Z" fill="#FFCA8F" />
          </>
        ) : phase === 'mid' ? (
          <>
            <Path d="M7 11H29V13H27V18H29V20H7Q1 15 7 11Z" fill="#4C8992" />
            <Path d="M8 13H27V18H8Q5 15 8 13Z" fill="#E4E8D4" />
            <Path d="M10 3H29Q35 7 29 12H10V10H12V5H10Z" fill="#D86D43" />
            <Path d="M12 5H28Q31 7 28 10H12Z" fill="#FFDFB0" />
            <Path d="M21 6H25V15L23 13 21 15Z" fill="#B6422A" />
          </>
        ) : (
          <>
            <Path d="M4 9Q10 7 17 11Q22 7 30 9V20Q23 18 17 22Q12 18 4 20Z" fill="#CB6544" />
            <Path d="M5 7Q10 6 17 10V20Q11 16 5 17Z" fill="#F9D398" stroke="#CD8354" />
            <Path d="M17 10Q22 6 29 7V17Q22 16 17 20Z" fill="#FFF2CE" stroke="#CD8354" />
            <Path d="M33 0L34.6 4.6 39 6 34.6 7.4 33 12 31.5 7.4 27 6 31.5 4.6Z" fill="#EDAC45" />
          </>
        )}
      </Svg>
    </View>
  );
});

const styles = StyleSheet.create({
  slot: { flex: 1, alignSelf: 'stretch' },
  // 让渐隐的边沿延伸到翻周箭头的透明内边距。
  weekSlot: { marginLeft: -14 },
  frame: {
    position: 'absolute', right: 0, bottom: -12, width: '100%', maxWidth: 212,
    aspectRatio: 1.1, maxHeight: 118, overflow: 'hidden',
  },
  compact: { maxWidth: 126, maxHeight: 67, bottom: -7 },
  panorama: { position: 'absolute', height: '100%', aspectRatio: 3, right: 0, bottom: 0 },
  image: { width: '100%', height: '100%' },
  accent: { flex: 1, maxWidth: 42, marginLeft: 6, overflow: 'hidden' },
});
