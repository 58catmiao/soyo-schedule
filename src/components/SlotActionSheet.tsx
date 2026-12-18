import { Animated, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { radius, type as t, themedStyles } from '../theme';
import { useSheetDrag } from './useSheetDrag';

interface Props {
  visible: boolean;
  /** 「周二 第 5 节 · 11 月 11 日」这种，让用户确认点中的是哪个格子 */
  slotLabel: string;
  /** 这个格子所在那天的日期，给待办用 */
  dateLabel: string;
  onAddCourse: () => void;
  onAddTodo: () => void;
  onClose: () => void;
}

/**
 * 点空白格子后的二选一。
 *
 * 不直接默认成「加课」：课表里的空位同样可能想记一件事（交作业、开会），
 * 让用户自己挑一次比猜错再退出重来便宜。
 */
export function SlotActionSheet({
  visible,
  slotLabel,
  dateLabel,
  onAddCourse,
  onAddTodo,
  onClose,
}: Props) {
  const styles = useStyles();
  const { translateY, dragHandlers } = useSheetDrag(onClose);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.fill}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <Animated.View style={[styles.sheet, { transform: [{ translateY }] }]}>
          <View style={styles.dragArea} {...dragHandlers}>
            <View style={styles.handle} />
          </View>
          <View style={styles.header}>
            <Text style={styles.title}>{slotLabel}</Text>
            <Text style={styles.subtitle}>{dateLabel}</Text>
          </View>

          <Pressable
            onPress={onAddCourse}
            style={({ pressed }) => [styles.action, pressed && styles.pressed]}
          >
            <View style={[styles.actionIcon, styles.courseIcon]}>
              <Text style={styles.courseGlyph}>＋</Text>
            </View>
            <View style={styles.actionText}>
              <Text style={styles.actionTitle}>添加课程</Text>
              <Text style={styles.actionHint}>按周重复排入课表</Text>
            </View>
            <Text style={styles.chevron}>›</Text>
          </Pressable>

          <Pressable
            onPress={onAddTodo}
            style={({ pressed }) => [styles.action, pressed && styles.pressed]}
          >
            <View style={[styles.actionIcon, styles.todoIcon]}>
              <Text style={styles.todoGlyph}>✓</Text>
            </View>
            <View style={styles.actionText}>
              <Text style={styles.actionTitle}>添加待办</Text>
              <Text style={styles.actionHint}>仅当天提醒，不占课时</Text>
            </View>
            <Text style={styles.chevron}>›</Text>
          </Pressable>

          <Pressable onPress={onClose} style={styles.cancelBtn}>
            <Text style={styles.cancelText}>取消</Text>
          </Pressable>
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
    paddingBottom: 14,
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
  header: { paddingHorizontal: 20, paddingBottom: 8 },
  title: { fontSize: t.title, fontWeight: '600', color: colors.ink },
  subtitle: { fontSize: t.micro, color: colors.inkFaint, marginTop: 4 },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 14,
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 13,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.lineStrong,
  },
  actionIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  courseIcon: { backgroundColor: colors.primarySoft },
  todoIcon: { backgroundColor: colors.linkSoft },
  courseGlyph: { fontSize: 18, fontWeight: '700', color: colors.primaryInk },
  todoGlyph: { fontSize: 16, fontWeight: '700', color: colors.link },
  actionText: { flex: 1 },
  actionTitle: { fontSize: t.bodyLg, fontWeight: '600', color: colors.ink },
  actionHint: { fontSize: t.micro, color: colors.inkSoft, marginTop: 3 },
  chevron: { fontSize: 20, color: colors.inkFaint },
  cancelBtn: { marginTop: 12, height: 44, alignItems: 'center', justifyContent: 'center' },
  cancelText: { fontSize: t.body, color: colors.inkSoft },
  pressed: { opacity: 0.7 },
}));
