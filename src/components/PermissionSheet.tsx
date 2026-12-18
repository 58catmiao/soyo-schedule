import { Animated, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { PermissionSnapshot } from '../permissions';
import { radius, type as t, themedStyles } from '../theme';
import { useSheetDrag } from './useSheetDrag';

interface Props {
  visible: boolean;
  snapshot: PermissionSnapshot;
  onRequestNotifications: () => void;
  onRequestExactAlarm: () => void;
  onOpenBattery: () => void;
  onOpenAutoStart: () => void;
  onOpenAppSettings: () => void;
  onClose: () => void;
}

type Tone = 'ok' | 'warn' | 'muted';

function statusOf(value: string): { text: string; tone: Tone } {
  if (value === 'granted') return { text: '已开启', tone: 'ok' };
  if (value === 'unsupported') return { text: '系统不需要', tone: 'muted' };
  if (value === 'unknown') return { text: '待确认', tone: 'muted' };
  return { text: '未开启', tone: 'warn' };
}

/**
 * 权限引导面板。
 *
 * 之前 soyo 从不主动要权限：通知、精确闹钟全靠系统默认，用户看到的就是
 * 「测试提醒不发」「30 分钟那条不响」。这里把四个开关摆在一页，
 * 每个都说清楚「不开会怎样」，而不是只丢一个系统弹窗。
 */
export function PermissionSheet({
  visible,
  snapshot,
  onRequestNotifications,
  onRequestExactAlarm,
  onOpenBattery,
  onOpenAutoStart,
  onOpenAppSettings,
  onClose,
}: Props) {
  const styles = useStyles();
  const { translateY, dragHandlers } = useSheetDrag(onClose);
  const notify = statusOf(snapshot.notifications);
  const alarm = statusOf(snapshot.exactAlarm);

  // 全部齐了就把标题换成结论，免得用户以为还有事要做
  const allReady = notify.tone !== 'warn' && alarm.tone !== 'warn';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      // 安卓 edge-to-edge 下不加这一项，状态栏那条会亮着，和压暗层对不上
      statusBarTranslucent
    >
      <View style={styles.fill}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <Animated.View style={[styles.sheet, { transform: [{ translateY }] }]}>
          <View style={styles.dragArea} {...dragHandlers}>
            <View style={styles.handle} />
          </View>
          <View style={styles.header}>
            <View style={styles.headerRow}>
              <Text style={styles.title}>{allReady ? '权限已齐全' : '补齐权限'}</Text>
              {/* 关闭统一放右上角：和「添加待办 / 课程详情」同一个位置，拇指也够得到 */}
              <Pressable
                onPress={onClose}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel="关闭权限面板"
                style={({ pressed }) => [styles.closeHit, pressed && styles.pressed]}
              >
                <Text style={styles.closeText}>关闭</Text>
              </Pressable>
            </View>
            <Text style={styles.subtitle}>
              {allReady
                ? '如需更稳，可将电池优化设为「不限制」。'
                : '未补齐时，课前提醒可能不响或不准时，桌面小组件也可能无法添加。'}
            </Text>
          </View>

          <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            <View style={styles.item}>
              <View style={styles.itemHead}>
                <Text style={styles.itemTitle}>通知权限</Text>
                <Text style={[styles.status, styles[notify.tone]]}>{notify.text}</Text>
              </View>
              <Text style={styles.itemHint}>未开启时，测试提醒与课前提醒均不会出现，也不震动。</Text>
              {notify.tone === 'warn' ? (
                <View style={styles.btnRow}>
                  <Pressable
                    onPress={onRequestNotifications}
                    style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
                  >
                    <Text style={styles.primaryText}>允许通知</Text>
                  </Pressable>
                  <Pressable
                    onPress={onOpenAppSettings}
                    style={({ pressed }) => [styles.ghostBtn, pressed && styles.pressed]}
                  >
                    <Text style={styles.ghostText}>系统设置</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>

            <View style={styles.item}>
              <View style={styles.itemHead}>
                <Text style={styles.itemTitle}>精确闹钟</Text>
                <Text style={[styles.status, styles[alarm.tone]]}>{alarm.text}</Text>
              </View>
              <Text style={styles.itemHint}>
                Android 12 起，非精确闹钟由系统合并发送，课前提醒可能延迟或遗漏。
              </Text>
              {alarm.tone === 'warn' ? (
                <View style={styles.btnRow}>
                  <Pressable
                    onPress={onRequestExactAlarm}
                    style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
                  >
                    <Text style={styles.primaryText}>前往允许</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>

            <View style={styles.item}>
              <View style={styles.itemHead}>
                <Text style={styles.itemTitle}>电池优化</Text>
                <Text style={[styles.status, styles.muted]}>建议关闭</Text>
              </View>
              <Text style={styles.itemHint}>
                小米、华为等机型在省电策略下会推迟息屏后的提醒，建议将 soyo 设为「不限制」。
              </Text>
              <View style={styles.btnRow}>
                <Pressable
                  onPress={onOpenBattery}
                  style={({ pressed }) => [styles.ghostBtn, pressed && styles.pressed]}
                >
                  <Text style={styles.ghostText}>前往设置</Text>
                </Pressable>
              </View>
            </View>

            <View style={styles.item}>
              <View style={styles.itemHead}>
                <Text style={styles.itemTitle}>自启动 / 后台运行</Text>
                <Text style={[styles.status, styles.muted]}>按机型</Text>
              </View>
              <Text style={styles.itemHint}>
                部分机型需单独允许「自启动」，否则重启后提醒可能不再排期。
              </Text>
              <View style={styles.btnRow}>
                <Pressable
                  onPress={onOpenAutoStart}
                  style={({ pressed }) => [styles.ghostBtn, pressed && styles.pressed]}
                >
                  <Text style={styles.ghostText}>前往设置</Text>
                </Pressable>
              </View>
            </View>
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const useStyles = themedStyles(({ colors, sheetSurface, backdropDim }) => StyleSheet.create({
  fill: { flex: 1 },
  backdrop: { flex: 1, ...backdropDim },
  sheet: {
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    maxHeight: '86%',
    paddingBottom: 10,
    ...sheetSurface,
  },
  dragArea: { paddingBottom: 8 },
  handle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.lineStrong,
    marginTop: 10,
  },
  header: { paddingHorizontal: 20, paddingBottom: 4 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  closeHit: { minWidth: 44, minHeight: 44, alignItems: 'flex-end', justifyContent: 'center' },
  closeText: { fontSize: t.body, color: colors.inkSoft, fontWeight: '600' },
  title: { fontSize: t.title, fontWeight: '700', color: colors.ink },
  subtitle: { fontSize: t.meta, color: colors.inkSoft, marginTop: 7, lineHeight: 19 },
  body: { paddingHorizontal: 16, paddingBottom: 26, paddingTop: 8 },
  item: {
    marginTop: 10,
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.lineStrong,
  },
  itemHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  itemTitle: { fontSize: t.bodyLg, fontWeight: '600', color: colors.ink },
  status: { fontSize: t.micro, fontWeight: '700' },
  ok: { color: colors.primaryInk },
  warn: { color: colors.danger },
  muted: { color: colors.inkFaint },
  itemHint: { fontSize: t.meta, color: colors.inkSoft, marginTop: 7, lineHeight: 19 },
  btnRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  primaryBtn: {
    flex: 1,
    // 40 差一点点压不到 44dp：整颗按钮抬到 44
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: { fontSize: t.meta, fontWeight: '600', color: colors.onPrimary },
  ghostBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: colors.glass,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ghostText: { fontSize: t.meta, color: colors.ink, fontWeight: '600' },
  pressed: { opacity: 0.7 },
}));
