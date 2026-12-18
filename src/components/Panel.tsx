import { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { radius, type as t, themedStyles } from '../theme';
import { safeBottom } from '../safeArea';

export function Panel({ title, close, children }: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ui = usePanelStyles();
  return (
    <Modal transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
      <KeyboardAvoidingView style={ui.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={ui.backdrop} onPress={close} accessibilityLabel="关闭面板" />
        <View style={[ui.sheet, { paddingBottom: safeBottom() + 12 }]}>
          <View style={ui.head}>
            <Text style={[ui.title, { flex: 1 }]}>{title}</Text>
            <Pressable onPress={close} hitSlop={10} accessibilityRole="button">
              <Text style={ui.accent}>关闭</Text>
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={ui.body}>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function Action({ label, run, primary, disabled }: {
  label: string; run: () => void; primary?: boolean; disabled?: boolean;
}) {
  const ui = usePanelStyles();
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={run}
      style={({ pressed }) => [ui.button, primary && ui.primary, (pressed || disabled) && ui.dim]}>
      <Text style={[ui.accent, primary && ui.white]}>{label}</Text>
    </Pressable>
  );
}

export const usePanelStyles = themedStyles(({ colors, sheetSurface, backdropDim }) => StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  backdrop: { ...StyleSheet.absoluteFill, ...backdropDim },
  sheet: { ...sheetSurface, maxHeight: '88%', width: '100%', maxWidth: 620, borderTopLeftRadius: 26, borderTopRightRadius: 26 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 18 },
  body: { paddingHorizontal: 20, paddingBottom: 12, gap: 12 },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  title: { color: colors.ink, fontSize: 19, fontWeight: '700' },
  strong: { color: colors.ink, fontSize: t.bodyLg, fontWeight: '700', lineHeight: 22 },
  text: { color: colors.inkSoft, fontSize: t.body, lineHeight: 21 },
  small: { color: colors.inkFaint, fontSize: t.meta, lineHeight: 19 },
  error: { color: colors.danger, fontSize: t.body, lineHeight: 21 },
  accent: { color: colors.primaryInk, fontSize: t.body, fontWeight: '700' },
  card: { backgroundColor: colors.track, padding: 14, borderRadius: 15, gap: 5 },
  input: { backgroundColor: colors.surface, paddingHorizontal: 12, paddingVertical: 11, minHeight: 44, borderRadius: 12, color: colors.ink, fontSize: t.body, borderWidth: 1, borderColor: colors.lineStrong },
  button: { alignItems: 'center', justifyContent: 'center', minHeight: 44, borderRadius: radius.card, backgroundColor: colors.primarySoft, paddingHorizontal: 14, paddingVertical: 10 },
  primary: { backgroundColor: colors.primary },
  white: { color: colors.onPrimary },
  dim: { opacity: 0.55 },
}));
