import { useEffect, useState } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Todo } from '../types';
import { describeDateFull, makeTodoId, shiftISODate } from '../todos';
import { radius, type as t, themedStyles, useTheme } from '../theme';
import { useSheetDrag } from './useSheetDrag';

interface Props {
  visible: boolean;
  /** 新建时的默认日期 'YYYY-MM-DD'；编辑时以 initial.date 为准 */
  date: string;
  today: string;
  /** 传了就是编辑 */
  initial?: Todo | null;
  onClose: () => void;
  onSave: (todo: Todo) => void;
  onDelete?: (id: string) => void;
}

/**
 * 待办编辑面板。
 *
 * 和课程表单一样从底部弹出、可下拉关闭；字段刻意只有三样：
 * 做什么、哪天、备注。待办的要义是快，多一个字段就多一次犹豫。
 */
export function AddTodoSheet({ visible, date, today, initial, onClose, onSave, onDelete }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { translateY, dragHandlers } = useSheetDrag(onClose);
  const [title, setTitle] = useState('');
  const [todoDate, setTodoDate] = useState(date);
  const [note, setNote] = useState('');
  const [done, setDone] = useState(false);
  /** 删除要点两次：第一次只是上膛，几秒后自动退弹 */
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!visible) return;
    if (initial) {
      setTitle(initial.title);
      setTodoDate(initial.date);
      setNote(initial.note ?? '');
      setDone(initial.done);
      return;
    }
    setTitle('');
    setTodoDate(date);
    setNote('');
    setDone(false);
  }, [visible, initial, date]);

  const canSave = title.trim().length > 0;

  // 每次打开都复位。只盯 id 盯不住：关掉再打开同一条待办时 id 根本没变，
  // 会带着上一次的 armed 一点就删（课程删除踩过同一个坑）。
  useEffect(() => {
    if (visible) setArmed(false);
  }, [visible, initial]);

  // 「再点一次」只在几秒内算数：放着不管就自动撤销，手滑也不会误删
  useEffect(() => {
    if (!armed) return undefined;
    const timer = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(timer);
  }, [armed]);

  const submit = () => {
    if (!canSave) return;
    onSave({
      id: initial?.id ?? makeTodoId(),
      title: title.trim(),
      date: todoDate,
      done: initial ? done : false,
      note: note.trim() || undefined,
    });
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      // 安卓 edge-to-edge 下不加这一项，状态栏那条不会跟着压暗
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable style={styles.backdrop} onPress={onClose} />
        <Animated.View style={[styles.sheet, { transform: [{ translateY }] }]}>
          <View style={styles.dragArea} {...dragHandlers}>
            <View style={styles.handle} />
          </View>
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>{initial ? '编辑待办' : '添加待办'}</Text>
            {/* 关闭统一放右上角（三个弹层同一位置）；表单里「关闭」比「取消」更少歧义 */}
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="关闭待办面板"
              style={({ pressed }) => [styles.closeHit, pressed && styles.pressed]}
            >
              <Text style={styles.closeText}>关闭</Text>
            </Pressable>
          </View>

          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.sheetBody}
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.fieldLabel}>内容</Text>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="例如 提交实验报告"
              placeholderTextColor={colors.textTertiary}
              style={styles.input}
              autoFocus
            />

            <Text style={styles.fieldLabel}>日期</Text>
            <View style={styles.dateRow}>
              <Pressable
                onPress={() => setTodoDate((d) => shiftISODate(d, -1))}
                accessibilityRole="button"
                accessibilityLabel="前一天"
                style={({ pressed }) => [styles.stepBtn, pressed && styles.pressed]}
              >
                <Text style={styles.stepBtnText}>‹</Text>
              </Pressable>
              <View style={styles.dateValue}>
                <Text style={styles.dateText}>{describeDateFull(todoDate, today)}</Text>
              </View>
              <Pressable
                onPress={() => setTodoDate((d) => shiftISODate(d, 1))}
                accessibilityRole="button"
                accessibilityLabel="后一天"
                style={({ pressed }) => [styles.stepBtn, pressed && styles.pressed]}
              >
                <Text style={styles.stepBtnText}>›</Text>
              </Pressable>
            </View>
            {/* 逐日步进只适合微调，常用的三天直接给快捷键（长按切换日期太隐蔽） */}
            <View style={styles.chipRow}>
              <Pressable onPress={() => setTodoDate(today)} style={styles.chip}>
                <Text style={styles.chipText}>今天</Text>
              </Pressable>
              <Pressable onPress={() => setTodoDate(shiftISODate(today, 1))} style={styles.chip}>
                <Text style={styles.chipText}>明天</Text>
              </Pressable>
              <Pressable onPress={() => setTodoDate(shiftISODate(today, 7))} style={styles.chip}>
                <Text style={styles.chipText}>一周后</Text>
              </Pressable>
            </View>

            <Text style={styles.fieldLabel}>备注</Text>
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder="选填"
              placeholderTextColor={colors.textTertiary}
              style={styles.input}
            />

            {initial ? (
              <Pressable onPress={() => setDone((v) => !v)} style={styles.doneRow}>
                <View style={[styles.checkbox, done && styles.checkboxOn]}>
                  {done ? <Text style={styles.checkboxMark}>✓</Text> : null}
                </View>
                <Text style={styles.doneText}>已完成</Text>
              </Pressable>
            ) : null}

            <Pressable
              onPress={submit}
              disabled={!canSave}
              style={({ pressed }) => [
                styles.saveBtn,
                !canSave && styles.saveBtnDisabled,
                pressed && canSave && styles.pressed,
              ]}
            >
              <Text style={styles.saveBtnText}>保存</Text>
            </Pressable>

            {initial && onDelete ? (
              <Pressable
                onPress={() => {
                  if (!armed) {
                    setArmed(true);
                    return;
                  }
                  onDelete(initial.id);
                }}
                accessibilityRole="button"
                accessibilityLabel={armed ? '再次点击确认删除待办' : '删除待办'}
                style={({ pressed }) => [
                  styles.deleteBtn,
                  armed && styles.deleteBtnArmed,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={[styles.deleteText, armed && styles.deleteTextArmed]}>
                  {armed ? '再次点击确认删除' : '删除待办'}
                </Text>
              </Pressable>
            ) : null}
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const useStyles = themedStyles(({ colors, sheetSurface, backdropDim }) => StyleSheet.create({
  fill: { flex: 1 },
  backdrop: { flex: 1, ...backdropDim },
  sheet: {
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    maxHeight: '88%',
    paddingBottom: 12,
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
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 6,
  },
  sheetTitle: { fontSize: t.title, fontWeight: '600', color: colors.ink },
  closeHit: { minWidth: 44, minHeight: 44, alignItems: 'flex-end', justifyContent: 'center' },
  closeText: { fontSize: t.body, color: colors.inkSoft, fontWeight: '600' },
  sheetBody: { paddingHorizontal: 20, paddingBottom: 28 },
  fieldLabel: {
    fontSize: t.micro,
    fontWeight: '600',
    color: colors.inkSoft,
    marginTop: 16,
    marginBottom: 6,
  },
  input: {
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.lineStrong,
    paddingHorizontal: 12,
    fontSize: t.bodyLg,
    color: colors.ink,
  },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dateValue: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateText: { fontSize: t.bodyLg, color: colors.ink, fontWeight: '600' },
  stepBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: { fontSize: 20, color: colors.ink, lineHeight: 22 },
  chipRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  chip: {
    height: 34,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: { fontSize: t.meta, color: colors.inkSoft },
  doneRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 18, minHeight: 44 },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  checkboxMark: { fontSize: 13, color: colors.onPrimary, fontWeight: '700', lineHeight: 15 },
  doneText: { fontSize: t.body, color: colors.ink },
  saveBtn: {
    marginTop: 20,
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnDisabled: { backgroundColor: colors.lineStrong },
  saveBtnText: { fontSize: t.bodyLg, fontWeight: '600', color: colors.onPrimary },
  deleteBtn: {
    marginTop: 10,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteBtnArmed: { backgroundColor: colors.danger },
  deleteText: { fontSize: t.body, color: colors.danger },
  deleteTextArmed: { color: colors.onPrimary, fontWeight: '600' },
  pressed: { opacity: 0.7 },
}));
