import { Linking, Platform, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { describeLead } from '../reminders';
import { colors, radius, type as t } from '../theme';
import { LeadDial } from './LeadDial';

interface Props {
  enabled: boolean;
  leadMinutes: number;
  /** 系统里实际排上的条数；null 表示还没算出来 */
  scheduledCount: number | null;
  /** granted / denied / unsupported */
  permission: 'granted' | 'denied' | 'unsupported' | 'unknown';
  /** 外面已经有「课前提醒」这个段落标题时，别再重复一遍 */
  showTitle?: boolean;
  onToggle: (enabled: boolean) => void;
  onLeadChange: (minutes: number) => void;
}

export function ReminderBar({
  enabled,
  leadMinutes,
  scheduledCount,
  permission,
  showTitle = true,
  onToggle,
  onLeadChange,
}: Props) {
  const supported = permission !== 'unsupported';

  const status = (() => {
    if (!supported) return '网页版无法接收通知，安装到手机后可用。';
    if (permission === 'denied') return '系统通知权限被拒，请前往设置允许。';
    if (!enabled) return `开启后每节课${describeLead(leadMinutes)}提醒。`;
    if (scheduledCount === null) return '正在排期…';
    if (scheduledCount === 0) return '近 7 天无待提醒课程。';
    return `已排 ${scheduledCount} 条 · 打开 App 时自动重排。`;
  })();

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <View style={styles.left}>
          {showTitle ? <Text style={styles.title}>课前提醒</Text> : null}
          <Text style={styles.status}>{status}</Text>
        </View>
        <Switch
          value={enabled}
          onValueChange={onToggle}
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

const styles = StyleSheet.create({
  wrap: {},
  row: { flexDirection: 'row', alignItems: 'center' },
  left: { flex: 1, paddingRight: 10 },
  title: { fontSize: t.body, color: colors.ink, fontWeight: '600' },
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
});
