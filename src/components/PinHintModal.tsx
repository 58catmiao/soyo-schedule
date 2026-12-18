import { Modal, Pressable, StyleSheet, Text } from 'react-native';
import { radius, type as t, themedStyles } from '../theme';

interface Props {
  visible: boolean;
  /** 「放到桌面」的请求有没有被 launcher 接走（true 也不代表真加上了） */
  accepted: boolean;
  onClose: () => void;
}

export function PinHintModal({ visible, accepted, onClose }: Props) {
  const styles = useStyles();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.card} onPress={() => undefined}>
          <Text style={styles.title}>把课表放到桌面</Text>
          <Text style={styles.body}>
            {accepted
              ? '已向系统发出添加请求。若桌面弹出确认框，点「添加」即可；若无响应，请按下列步骤手动添加：'
              : '当前桌面不支持应用直接弹出添加框，请按下列步骤手动添加：'}
          </Text>
          <Text style={styles.step}>1. 返回桌面，长按空白处</Text>
          <Text style={styles.step}>2. 选择「添加小部件 / 桌面小组件」</Text>
          <Text style={styles.step}>3. 找到「soyo」，选择「soyo 今日课表」并拖到桌面</Text>
          <Text style={styles.note}>
            长按调整大小。小号看下一节，中号看今天，拉宽后能同时看今天与明天。有课时显示，桌面可能延迟刷新。
          </Text>
          <Pressable
            onPress={onClose}
            style={({ pressed }) => [styles.button, pressed && styles.pressed]}
          >
            <Text style={styles.buttonText}>知道了</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const useStyles = themedStyles(({ colors, sheetSurface, backdropDim }) => StyleSheet.create({
  pressed: { opacity: 0.7 },
  backdrop: {
    flex: 1,
    ...backdropDim,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 340,
    borderRadius: radius.card,
    padding: 22,
    ...sheetSurface,
  },
  title: { fontSize: t.title, fontWeight: '700', color: colors.ink },
  body: { marginTop: 9, fontSize: t.body, lineHeight: 21, color: colors.inkSoft },
  step: { marginTop: 9, fontSize: t.body, lineHeight: 21, color: colors.ink },
  note: { marginTop: 13, fontSize: t.micro, lineHeight: 18, color: colors.inkFaint },
  button: {
    marginTop: 18,
    height: 46,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontSize: t.bodyLg, fontWeight: '600', color: colors.onPrimary },
}));
