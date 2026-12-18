/**
 * 赞助弹窗：选金额 → 付款（能跳转就开支付页，不能就显示收款码）→ 成功。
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
import { radius, type as t, themedStyles, useTheme } from '../theme';
import { safeBottom } from '../safeArea';
import { openPayPage } from '../sponsor';
import { PaperPlaneButton } from './PaperPlaneButton';

/** 作者本人的支付宝收款码，随包发出，不联网也能扫；码里装的就是 SPONSOR_PAY_URL */
const PAY_QR = require('../../assets/pay-qr-alipay.png');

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
  const styles = useStyles();
  const { colors } = useTheme();
  const [step, setStep] = useState<Step>('amount');
  const [customOpen, setCustomOpen] = useState(false);
  const [customText, setCustomText] = useState('');
  const [focused, setFocused] = useState(false);
  /** 付款这步是「刚打开了支付页」还是「在扫兜底码」，文案不一样 */
  const [payLink, setPayLink] = useState(false);
  /** 支付页没打开：留在金额这步就地提示，别把用户送进一个空白页 */
  const [payError, setPayError] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** 打开支付页是异步的，连点两下不要开出两个页面 */
  const opening = useRef(false);
  /** 每次显示 / 隐藏 +1：openPayPage 回来时若已经关了或重开过，这次结果就作废 */
  const sessionRef = useRef(0);

  // 关闭后重置，而且放在「已经不可见」之后再做：
  // 若在 onClose 里立刻重置，fade 出去的那几帧会闪一下第 1 步的内容。
  useEffect(() => {
    sessionRef.current += 1;
    if (visible) return;
    setStep('amount');
    setCustomOpen(false);
    setCustomText('');
    setFocused(false);
    setPayLink(false);
    setPayError(false);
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

  const handlePayPress = async () => {
    if (opening.current) return;
    opening.current = true;
    const session = sessionRef.current;
    try {
      const result = await openPayPage();
      if (session !== sessionRef.current) return;
      if (result === 'failed') {
        setPayError(true);
        return;
      }
      // 'opened' 进付款页那步；'unconfigured' 也进，只是文案落在扫码上
      setPayError(false);
      setPayLink(result === 'opened');
      setStep('pay');
    } finally {
      opening.current = false;
    }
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
                  accessibilityLabel={`去支付，赞助 ${amount} 元：打开支付宝付款页`}
                  disabled={payDisabled}
                  onPress={() => void handlePayPress()}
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

                {payError ? (
                  <View style={styles.errorRow}>
                    <Text style={styles.errorText}>打开支付页失败，可以先扫下面的码</Text>
                    <Pressable
                      accessibilityRole="button"
                accessibilityLabel="展开支付宝收款码"
                      onPress={() => {
                        setPayLink(false);
                        setStep('pay');
                      }}
                      hitSlop={10}
                      style={styles.linkHit}
                    >
                      <Text style={styles.linkText}>展开二维码</Text>
                    </Pressable>
                  </View>
                ) : null}
              </>
            ) : null}

            {step === 'pay' ? (
              <>
                <View style={styles.headerRow}>
                  <Text style={styles.title}>{payLink ? '去付款页付款' : '扫码支付'}</Text>
                  <Text style={styles.headerAmount}>¥{amount}</Text>
                </View>

                {/* 支付宝收款码随包带走，不联网也能扫；支付页打不开时就是它兜底。 */}
                <View style={styles.qrBox}>
                  <Image
                    source={PAY_QR}
                    style={styles.qr}
                    resizeMode="contain"
                    accessibilityLabel="支付宝收款码，可长按保存后用支付宝扫"
                  />
                </View>

                <Text style={styles.payHint}>
                  {payLink
                    ? '打不开付款页的话，也可以扫这个码'
                    : '用支付宝扫这个码，付完点下面'}
                </Text>

                <Pressable
                  accessibilityRole="button"
                  onPress={() => setStep('done')}
                  style={({ pressed }) => [
                    styles.primaryBtn,
                    styles.payPrimary,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.primaryText}>
                    {payLink ? '付款完成，点这里' : '我已经支持了'}
                  </Text>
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

const useStyles = themedStyles(({ colors, sheetSurface, backdropDim }) => StyleSheet.create({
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
  /** 支付页打不开时的就地提示：红字 + 右边跟着扫码兜底入口 */
  errorRow: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  errorText: {
    flexShrink: 1,
    fontSize: t.meta,
    color: colors.danger,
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
}));
