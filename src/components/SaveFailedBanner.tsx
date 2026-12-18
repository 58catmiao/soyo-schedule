import { Pressable, StyleSheet, Text, View } from 'react-native';
import { radius, type as t, themedStyles } from '../theme';

interface Props {
  onRetry: () => void;
}

/**
 * 落盘失败的提示。
 *
 * 写不进去时界面必须能看见：否则用户改了课表、下次打开发现回退了，
 * 只会以为 App 在吃数据。贴在标签栏上方，三个页签都看得见。
 */
export function SaveFailedBanner({ onRetry }: Props) {
  const styles = useStyles();
  return (
    <View style={styles.banner}>
      <Text style={styles.text}>这次改动没存到本地，内容还在当前界面</Text>
      <Pressable
        onPress={onRetry}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel="重试保存"
        style={({ pressed }) => [styles.retryHit, pressed && styles.pressed]}
      >
        <Text style={styles.retry}>重试</Text>
      </Pressable>
    </View>
  );
}

const useStyles = themedStyles(({ colors }) => StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 14,
    marginBottom: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.danger,
    backgroundColor: colors.dangerSoft,
  },
  text: { flex: 1, fontSize: t.meta, lineHeight: 17, color: colors.danger },
  retryHit: { paddingHorizontal: 8, paddingVertical: 4 },
  retry: { fontSize: t.meta + 0.5, fontWeight: '700', color: colors.danger },
  pressed: { opacity: 0.7 },
}));
