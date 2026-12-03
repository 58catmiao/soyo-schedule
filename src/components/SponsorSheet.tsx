/**
 * 赞助弹窗：选金额 → 扫码 → 成功。
 *
 * 三步都装同一个 Modal 里，只换内容：这样从「付款」到「感谢」不会再来一次
 * 弹层进出动画，情绪是连着的。金额只在这里用，所以状态不往上抬。
 */
import { useEffect, useRef, useState } from 'react';
import {
  Image,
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
import { backdropDim, colors, radius, sheetSurface, type as t } from '../theme';
import { safeBottom } from '../safeArea';
import { PaperPlaneButton } from './PaperPlaneButton';

/** 作者本人的微信收款码，随包发出，不联网也能扫 */
const PAY_QR = require('../../assets/pay-qr.png');

type Step = 'amount' | 'pay' | 'done';

/** 金额上限：二维码是个人收款码，大额走这里没必要，也避免手滑输错 */
const MAX_AMOUNT = 200;
/** 纸飞机动画开始后停留多久再收掉弹窗，留够时间看对勾和细环 */
const CLOSE_AFTER_SEND_MS = 1200;

export type SponsorSheetProps = {
  visible: boolean;
  onClose: () => void;
};

export function SponsorSheet({ visible, onClose }: SponsorSheetProps) {
  const [step, setStep] = useState<Step>('amount');
  const [customOpen, setCustomOpen] = useState(false);
  const [customText, setCustomText] = useState('');
  const [focused, setFocused] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 关闭后重置，而且放在「已经不可见」之后再做：
  // 若在 onClose 里立刻重置，fade 出去的那几帧会闪一下第 1 步的内容。
  useEffect(() => {
    if (visible) return;
    setStep('amount');
    setCustomOpen(false);
    setCustomText('');
    setFocused(false);
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  }, [visible]);

  useEffect(
    () => () => {
      if (closeTimer.current) clearTimeout(closeTimer.current);
    },
    [],
  );

  // 数字键盘在 iOS 上仍可能带小数点/符号，这里直接只留数字，最多三位
  const handleCustomText = (next: string) => {
    setCustomText(next.replace(/[^\d]/g, '').slice(0, 3));
  };

  const customValue = Number(customText);
  const customValid =
    customText.length > 0 && customValue >= 1 && customValue <= MAX_AMOUNT;
  const amount = customOpen ? (customValid ? customValue : 0) : 1;
  const payDisabled = customOpen && !customValid;

  const close = () => {
    // 重置交给上面的 effect：这里只负责把「要关」这件事告诉外面
    onClose();
  };

  const handleSent = () => {
    // 动画已经把「发送」播完了，这里只是给用户 1.2s 看完成功态
    if (closeTimer.current) return;
    closeTimer.current = setTimeout(() => {
      closeTimer.current = null;
      onClose();
    }, CLOSE_AFTER_SEND_MS);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={close}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/*
          压暗层单独摊一层、不和卡片同父：早先 Pressable 直接包住 sheet，
          点卡片里的任何空白都会顺带把弹窗关掉。
        */}
        <Pressable style={styles.backdrop} onPress={close} />

        <View
          style={[styles.sheet, { paddingBottom: 28 + safeBottom() }]}
          accessibilityViewIsModal
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.body}
          >
            {step === 'amount' ? (
              <>
                <Text style={styles.title}>赞助 soyo</Text>
                <Text style={styles.desc}>
                  {'如果能有你的一份赞助的话，作者会很开心的，当然没有也没关系：）'}
                </Text>

                <View style={styles.amountRow}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: !customOpen }}
                    onPress={() => setCustomOpen(false)}
                    style={({ pressed }) => [
                      styles.amountBtn,
                      !customOpen && styles.amountBtnOn,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text style={[styles.amountText, !customOpen && styles.amountTextOn]}>
                      ¥1
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: customOpen }}
                    onPress={() => setCustomOpen(true)}
                    style={({ pressed }) => [
                      styles.amountBtn,
                      customOpen && styles.amountBtnOn,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text style={[styles.amountText, customOpen && styles.amountTextOn]}>
                      自定义
                    </Text>
                  </Pressable>
                </View>

                {customOpen ? (
                  <>
                    <View style={[styles.inputRow, focused && styles.inputRowFocus]}>
                      <Text style={styles.currency}>¥</Text>
                      <TextInput
                        value={customText}
                        onChangeText={handleCustomText}
                        onFocus={() => setFocused(true)}
                        onBlur={() => {
                          setFocused(false);
                          // 失焦时把 001 这类写法收成数值本身，扫码页的金额才不像手滑
                          if (customValid) setCustomText(String(customValue));
                        }}
                        keyboardType="numeric"
                        maxLength={3}
                        placeholder="输入金额"
                        placeholderTextColor={colors.inkFaint}
                        selectionColor={colors.primary}
                        style={styles.input}
                        accessibilityLabel="自定义赞助金额"
                      />
                    </View>
                    {customText.length > 0 && !customValid ? (
                      <Text style={styles.hint}>金额填 1–200 的整数</Text>
                    ) : null}
                  </>
                ) : null}

                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ disabled: payDisabled }}
                  disabled={payDisabled}
                  onPress={() => setStep('pay')}
                  style={({ pressed }) => [
                    styles.primaryBtn,
                    payDisabled && styles.primaryBtnOff,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={[styles.primaryText, payDisabled && styles.primaryTextOff]}>
                    去支付
                  </Text>
                </Pressable>
              </>
            ) : null}

            {step === 'pay' ? (
              <>
                <View style={styles.headerRow}>
                  <Text style={styles.title}>扫码支付</Text>
                  <Text style={styles.headerAmount}>¥{amount}</Text>
                </View>

                {/* 收款码是作者本人的微信个人码，随包发出去，不联网也能扫 */}
                <View style={styles.qrBox}>
                  <Image source={PAY_QR} style={styles.qr} resizeMode="contain" />
                </View>

                <Text style={styles.payHint}>用微信扫这个码，付完点下面</Text>

                <Pressable
                  accessibilityRole="button"
                  onPress={() => setStep('done')}
                  style={({ pressed }) => [
                    styles.primaryBtn,
                    styles.payPrimary,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.primaryText}>我已经支持了</Text>
                </Pressable>

                <Pressable
                  accessibilityRole="link"
                  onPress={close}
                  hitSlop={10}
                  style={styles.linkHit}
                >
                  <Text style={styles.linkText}>不付也没关系，soyo 照样用</Text>
                </Pressable>
              </>
            ) : null}

            {step === 'done' ? (
              <>
                <Text style={styles.thanks}>谢谢，这学期也一起过</Text>
                <Text style={styles.amountBig}>¥{amount}</Text>
                <View style={styles.sendWrap}>
                  <PaperPlaneButton label="发送" successLabel="已支持" onSend={handleSent} />
                </View>
              </>
            ) : null}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { flex: 1, ...backdropDim },
  sheet: {
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    // 最高 420：再高就不像「一张小卡片」，三步的内容也都不需要
    maxHeight: 420,
    paddingHorizontal: 20,
    paddingTop: 16,
    ...sheetSurface,
  },
  body: { paddingBottom: 2 },
  title: {
    fontSize: t.title,
    fontWeight: '700',
    color: colors.ink,
    letterSpacing: -0.2,
  },
  desc: {
    marginTop: 8,
    fontSize: t.body,
    lineHeight: 21,
    color: colors.inkSoft,
  },
  amountRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },
  amountBtn: {
    flex: 1,
    height: 52,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  amountBtnOn: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  amountText: {
    fontSize: t.bodyLg,
    fontWeight: '600',
    color: colors.inkSoft,
  },
  amountTextOn: { color: colors.primaryInk },
  inputRow: {
    marginTop: 10,
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
  },
  inputRowFocus: { borderColor: colors.primaryInk },
  currency: {
    marginRight: 8,
    fontSize: t.bodyLg,
    color: colors.inkSoft,
  },
  input: {
    flex: 1,
    padding: 0,
    fontSize: t.bodyLg,
    color: colors.ink,
  },
  hint: {
    marginTop: 8,
    fontSize: t.meta,
    color: colors.inkFaint,
  },
  primaryBtn: {
    marginTop: 20,
    height: 50,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  /** 扫码这步内容高，按钮往上收一点，才不用滚就能看到「我已经支持了」 */
  payPrimary: { marginTop: 12 },
  primaryBtnOff: { backgroundColor: colors.track },
  primaryText: {
    fontSize: t.bodyLg,
    fontWeight: '600',
    color: colors.onPrimary,
  },
  primaryTextOff: { color: colors.inkFaint },
  pressed: { opacity: 0.75 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  headerAmount: {
    fontSize: t.title,
    fontWeight: '600',
    color: colors.primaryInk,
  },
  qrBox: {
    alignSelf: 'center',
    width: 220,
    height: 220,
    borderRadius: radius.card,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qr: { width: '100%', height: '100%' },
  payHint: {
    marginTop: 6,
    fontSize: t.body,
    color: colors.inkSoft,
    textAlign: 'center',
  },
  linkHit: {
    alignSelf: 'center',
    marginTop: 4,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  linkText: {
    fontSize: t.meta,
    color: colors.inkSoft,
    textDecorationLine: 'underline',
  },
  thanks: {
    marginTop: 8,
    fontSize: t.title,
    fontWeight: '700',
    color: colors.ink,
    textAlign: 'center',
  },
  amountBig: {
    marginTop: 6,
    fontSize: t.display,
    fontWeight: '700',
    // 大号赭红当字才够对比；#CC4520 直接当正文色只有 3.7:1
    color: colors.primaryInk,
    textAlign: 'center',
  },
  sendWrap: {
    marginTop: 18,
    alignItems: 'center',
  },
});
