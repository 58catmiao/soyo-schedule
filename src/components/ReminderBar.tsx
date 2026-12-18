import { Linking, Platform, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { reminderStatusText } from '../reminders';
import { radius, type as t, themedStyles, useTheme } from '../theme';
import { LeadDial } from './LeadDial';

interface Props {
  enabled: boolean;
  leadMinutes: number;
  /** 系统里实际排上的条数；null 表示还没算出来 */
  scheduledCount: number | null;
  error: string | null;
  onRetry: () => void;
  /** granted / denied / unsupported */
  permission: 'granted' | 'denied' | 'unsupported' | 'unknown';
  onToggle: (enabled: boolean) => void;
  onLeadChange: (minutes: number) => void;
}

export function ReminderBar({
  enabled,
  leadMinutes,
  scheduledCount,
  error,
  onRetry,
  permission,
  onToggle,
  onLeadChange,
}: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const supported = permission !== 'unsupported';

  // 文案口径统一放在 reminders.ts 的纯函数里：天数跟着排期窗口走，不再手写。
  const status = reminderStatusText({ supported, permission, enabled, leadMinutes, scheduledCount });

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <View style={styles.left}>
          {/* 标题交给外面的分组卡片（「课前提醒」），这里只留一行状态说明 */}
          {error ? (
            <Pressable accessibilityRole="button" onPress={onRetry} hitSlop={8}>
              <Text style={[styles.status, { color: colors.danger }]}>{error} · 点此重试</Text>
            </Pressable>
          ) : <Text style={styles.status}>{status}</Text>}
        </View>
        <Switch
          value={enabled}
          onValueChange={onToggle}
          accessibilityRole="switch"
          accessibilityLabel="课前提醒"
          accessibilityState={{ checked: enabled }}
          accessibilityHint={enabled ? '关闭后不再在课前提醒' : '开启后在每节课前提醒'}
          trackColor={{ true: colors.primary, false: colors.lineStrong }}
          thumbColor="#FFFFFF"
          // 网页端读的是 activeThumbColor / activeTrackColor，不认 thumbColor
          {...(Platform.OS === 'web'
            ? ({ activeThumbColor: '#FFFFFF', activeTrackColor: colors.primary } as object)
            : null)}
        />
      </View>

      {/* 权限被拒不只是一句话：直接给一条能走的路，比让用户自己去翻设置强 */}
      {permission === 'denied' ? (
        <Pressable
          onPress={() => {
            void Linking.openSettings();
          }}
          style={({ pressed }) => [styles.openSettings, pressed && styles.pressed]}
        >
          <Text style={styles.openSettingsText}>前往系统设置开启通知</Text>
        </Pressable>
      ) : null}

      {/* 网页版也能调：开关和旋钮照常可用，只是这里不会真的发通知 */}
      {enabled ? <LeadDial value={leadMinutes} onChange={onLeadChange} /> : null}
    </View>
  );
}

const useStyles = themedStyles(({ colors }) => StyleSheet.create({
  wrap: {},
  row: { flexDirection: 'row', alignItems: 'center' },
  left: { flex: 1, paddingRight: 10 },
  status: { fontSize: t.micro, color: colors.inkSoft, marginTop: 4, lineHeight: 17 },
  openSettings: {
    marginTop: 10,
    alignSelf: 'flex-start',
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.lineStrong,
    backgroundColor: colors.surface,
  },
  openSettingsText: { fontSize: t.micro + 0.5, color: colors.ink, fontWeight: '600' },
  pressed: { opacity: 0.7 },
}));
