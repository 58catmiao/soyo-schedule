import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Constants from 'expo-constants';
import { Semester } from '../types';
import { ReminderPrefs } from '../reminderPrefs';
import type { PermissionSnapshot } from '../permissions';
import { radius, type as t, themedStyles } from '../theme';
import { safeTop } from '../safeArea';
import type { Campus } from '../campus';
import { CampusScene } from '../components/CampusScene';
import { ReminderBar } from '../components/ReminderBar';
import {
  formatLogTime,
  loadImportLog,
  shareImportLog,
  type ImportLogEntry,
} from '../importLog';
import type { UpdateInfo, UpdateSource, UpdateStatus } from '../updater';
import type { InstallView } from '../hooks/useUpdateCheck';

/** 字节 → 「12.3 MB」；拿不到长度（-1）时给个破折号 */
function formatMB(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** 更新源的显示名：写清楚是从哪拿的，用户才看得出有没有走国内源 */
function sourceLabel(source: UpdateSource | null | undefined): string {
  if (source === 'gitee') return 'Gitee';
  if (source === 'github') return 'GitHub';
  return '未检查';
}

interface Props {
  campus: Campus;
  semester: Semester;
  courseCount: number;
  /** 设置页现在是不是正在看的那一页（三个页签常驻挂载，靠它触发进页时刷新） */
  active: boolean;
  /** 网页导入弹层开着时先别读诊断，等关掉（importOpen 变 false）再读最新的 */
  importOpen: boolean;
  /**
   * 课表为空时主控传 true：回顾页翻不出任何数字，入口留着只会点进去看空屏。
   * 不传按「有课」处理，调用方不必为旧场景补一个 false。
   */
  recapDisabled?: boolean;
  prefs: ReminderPrefs;
  permission: 'granted' | 'denied' | 'unsupported' | 'unknown';
  permissions: PermissionSnapshot;
  scheduledCount: number | null;
  scheduleError: string | null;
  retrySchedule: () => void;
  onEvening: () => void;
  onLocation: () => void;
  /** 「11 月 10 日 08:45 · 高等数学」，没有排期时为 null */
  nextReminderLabel: string | null;
  testState: 'idle' | 'sent' | 'failed';
  onToggleReminders: (enabled: boolean) => void;
  onLeadChange: (minutes: number) => void;
  onTestReminder: () => void;
  onOpenPermissionGuide: () => void;
  onOpenImport: () => void;
  onExams: () => void;
  onLibrary: () => void;
  onOpenRecap: () => void;
  onOpenSponsor: () => void;
  onPinWidget: () => void;
  onShiftStart: (days: number) => void;
  onChangeWeeks: (delta: number) => void;
  onClearCourses: () => void;
  updateInfo: UpdateInfo | null;
  updateStatus: UpdateStatus;
  /** 最近一次检查用的源，界面用它写「来自 Gitee / GitHub」 */
  updateChecked: { source: UpdateSource | null; latest: string | null };
  onCheckUpdate: () => void;
  onOpenUpdate: () => void;
  /** 应用内下载 + 调起安装器的状态 */
  installView: InstallView;
  onInstall: () => void;
  onCancelInstall: () => void;
}

/** 一个设置分组：一张毛玻璃卡，里面用缩进细线分行 */
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.sectionBody}>{children}</View>
    </View>
  );
}

function ActionRow({
  label,
  value,
  onPress,
  danger,
  last,
  disabled,
}: {
  label: string;
  value?: string;
  onPress: () => void;
  danger?: boolean;
  last?: boolean;
  /** 暂时做不了的入口：置灰、不给箭头、也不吃掉点击 */
  disabled?: boolean;
}) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled) }}
      style={({ pressed }) => [
        styles.actionRow,
        !last && styles.rowRule,
        pressed && !disabled && styles.pressed,
      ]}
    >
      <Text style={[styles.actionLabel, danger && styles.dangerText, disabled && styles.mutedLabel]}>
        {label}
      </Text>
      {value ? <Text style={styles.actionValue}>{value}</Text> : null}
      {disabled ? null : <Text style={styles.chevron}>›</Text>}
    </Pressable>
  );
}

export function SettingsScreen({
  campus,
  semester,
  courseCount,
  active,
  importOpen,
  recapDisabled = false,
  prefs,
  permission,
  permissions,
  scheduledCount,
  scheduleError,
  retrySchedule,
  onEvening,
  onLocation,
  nextReminderLabel,
  testState,
  onToggleReminders,
  onLeadChange,
  onTestReminder,
  onOpenPermissionGuide,
  onOpenImport,
  onExams,
  onLibrary,
  onOpenRecap,
  onOpenSponsor,
  onPinWidget,
  onShiftStart,
  onChangeWeeks,
  onClearCourses,
  updateInfo,
  updateStatus,
  updateChecked,
  onCheckUpdate,
  onOpenUpdate,
  installView,
  onInstall,
  onCancelInstall,
}: Props) {
  const styles = useStyles();
  const topPad = safeTop();
  const [clearArmed, setClearArmed] = useState(false);
  /** 最近一次网页导入的诊断快照；导入页不再摆日志，都收在这里 */
  const [importLog, setImportLog] = useState<ImportLogEntry | null>(null);
  const [logNote, setLogNote] = useState('');

  const alarmOk = permissions.exactAlarm === 'granted' || permissions.exactAlarm === 'unsupported';
  const notifyOk = permissions.notifications === 'granted' || permissions.notifications === 'unsupported';
  const unsupported = permission === 'unsupported';
  const permissionLabel = unsupported ? '网页预览' : notifyOk && alarmOk ? '均已开启' : '有未开启项';

  useEffect(() => {
    if (!active || importOpen) return undefined;
    let cancelled = false;
    setLogNote('');
    void (async () => {
      const entry = await loadImportLog();
      if (!cancelled) setImportLog(entry);
    })();
    return () => {
      cancelled = true;
    };
  }, [active, importOpen]);

  // 「再点一次」会自己失效：不设时限的话，隔很久手滑点到同一个位置也会清空。
  useEffect(() => {
    if (!clearArmed) return undefined;
    const timer = setTimeout(() => setClearArmed(false), 4000);
    return () => clearTimeout(timer);
  }, [clearArmed]);

  const handleExportLog = async () => {
    // 导出时现读一次最新记录：导入刚结束时页签可能一直没切过，别把上一份旧快照当现场发出去
    const entry = await loadImportLog();
    setImportLog(entry);
    const ok = await shareImportLog(entry);
    setLogNote(ok ? '' : '无法打开分享，请稍后重试。');
  };

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={[styles.body, { paddingTop: topPad + 10 }]}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.heading}>
        <Text style={styles.title}>设置</Text>
        <CampusScene campus={campus} compact />
      </View>

      <Section title="权限">
        <ActionRow label="提醒送达" disabled={unsupported} value={permissionLabel} onPress={onOpenPermissionGuide} />
        <Text style={notifyOk && alarmOk ? styles.note : styles.noteDanger}>
          {unsupported ? '网页版可预览提醒设置，系统通知请在手机上开启。' : notifyOk && alarmOk
            ? '通知与精确闹钟均已开启。如需息屏后仍准时，请将省电策略设为「不限制」。'
            : '提醒无声、不震动或不准时，通常与下列权限有关：通知决定是否提醒，精确闹钟与省电策略决定是否准时。'}
        </Text>
      </Section>

      <Section title="课前提醒">
        <ReminderBar
          enabled={prefs.enabled}
          leadMinutes={prefs.leadMinutes}
          scheduledCount={scheduledCount}
          error={scheduleError}
          onRetry={retrySchedule}
          permission={permission}
          onToggle={onToggleReminders}
          onLeadChange={onLeadChange}
        />

        <Pressable
          onPress={onTestReminder}
          style={({ pressed }) => [styles.testBtn, pressed && styles.pressed]}
        >
          <Text style={styles.testBtnText}>发送测试提醒</Text>
        </Pressable>
        <Text style={styles.note}>
          {testState === 'sent'
            ? '已发出。请将 App 置于后台，5 秒内应收到通知。'
            : testState === 'failed'
              ? '发送失败：请检查系统通知权限，或确认当前非网页预览。'
              : '点击后 5 秒发一条，内容与真正的课前提醒一致（课名 · 教室 + 天气），用来确认样式、权限与声音。'}
        </Text>
        {nextReminderLabel ? (
          <View style={styles.kvRow}>
            <Text style={styles.kvLabel}>下一条</Text>
            <Text style={styles.kvValue}>{nextReminderLabel}</Text>
          </View>
        ) : null}
      </Section>

      <Section title="预告与天气">
        {prefs.enabled && <>
          <ActionRow label="明日预告" value={prefs.evening ? '每晚 21:00' : '已关闭'} onPress={onEvening} />
          <Text style={styles.note}>明天有课或考试时，预告第一堂课、考试与要带的东西。在编辑课程中填写携带物品。</Text>
        </>}
        <ActionRow label="使用所在地天气" value={prefs.localWeather ? '已开启' : '关闭 · 郑大校园'} onPress={onLocation} last />
        <Text style={styles.note}>默认只用郑大校园的固定坐标。开启后会请求前台定位，将保留两位小数的经纬度发给 Open-Meteo 查询天气。取不到位置时不更新。</Text>
      </Section>
      <Section title="学期">
        <ActionRow label="考试模式" value={prefs.examMode ? '已开启' : '添加考试'} onPress={onExams} />
        <ActionRow label="课表备份与学期" value="恢复 · 切换 · 换机" onPress={onLibrary} />
        <View style={styles.kvRow}>
          <Text style={styles.kvLabel}>名称</Text>
          <Text style={styles.kvValue}>{semester.name}</Text>
        </View>
        <View style={styles.kvRow}>
          <Text style={styles.kvLabel}>第 1 周周一</Text>
          <View style={styles.kvRight}>
            <Pressable
              onPress={() => onShiftStart(-7)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="起始日往前一周"
              style={({ pressed }) => [styles.stepBtn, pressed && styles.pressed]}
            >
              <Text style={styles.stepBtnText}>−7 天</Text>
            </Pressable>
            <Text style={styles.kvValue}>{semester.startDate}</Text>
            <Pressable
              onPress={() => onShiftStart(7)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="起始日往后一周"
              style={({ pressed }) => [styles.stepBtn, pressed && styles.pressed]}
            >
              <Text style={styles.stepBtnText}>+7 天</Text>
            </Pressable>
          </View>
        </View>
        <View style={styles.kvRow}>
          <Text style={styles.kvLabel}>总周数</Text>
          <View style={styles.kvRight}>
            <Pressable
              onPress={() => onChangeWeeks(-1)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="减少一周"
              style={({ pressed }) => [styles.stepBtn, pressed && styles.pressed]}
            >
              <Text style={styles.stepGlyph}>−</Text>
            </Pressable>
            <Text style={styles.kvValue}>{semester.totalWeeks} 周</Text>
            <Pressable
              onPress={() => onChangeWeeks(1)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="增加一周"
              style={({ pressed }) => [styles.stepBtn, pressed && styles.pressed]}
            >
              <Text style={styles.stepGlyph}>+</Text>
            </Pressable>
          </View>
        </View>
        <Text style={styles.note}>
          修改起始日会整体平移所有课程日期；导入课表时将按教务系统学期覆盖此处设置。
        </Text>
      </Section>

      <Section title="课表">
        <ActionRow
          label="导入课表"
          value={courseCount ? `现有 ${courseCount} 门` : '暂无课程'}
          onPress={onOpenImport}
        />
        <ActionRow
          label="学期回顾"
          value={recapDisabled ? '课表是空的' : '翻一翻这学期'}
          onPress={onOpenRecap}
          disabled={recapDisabled}
        />
        <ActionRow label="放到手机桌面" value="下一节 · 今天 · 明天" onPress={onPinWidget} />
        <Pressable
          onPress={() => {
            if (!clearArmed) {
              setClearArmed(true);
              return;
            }
            setClearArmed(false);
            onClearCourses();
          }}
          style={({ pressed }) => [
            styles.actionRow,
            pressed && styles.pressed,
            clearArmed && styles.armedRow,
          ]}
        >
          <Text style={[styles.actionLabel, styles.dangerText]}>
            {clearArmed ? '再次点击将清空全部课程' : '清空全部课程'}
          </Text>
          <Text style={styles.chevron}>›</Text>
        </Pressable>
      </Section>

      <Section title="关于">
        <View style={styles.kvRow}>
          <Text style={styles.kvLabel}>版本</Text>
          <Text style={styles.kvValue}>soyo {Constants.expoConfig?.version ?? '—'}</Text>
        </View>

        {updateInfo ? (
          <View style={styles.updateBox}>
            <Text style={styles.updateTitle}>新版本 {updateInfo.version}</Text>
            <Text style={styles.updateSource}>
              下载源 {sourceLabel(updateInfo.source)} · 首选国内直连，失败自动换另一个源
            </Text>
            {updateInfo.notes ? <Text style={styles.updateNotes}>{updateInfo.notes}</Text> : null}

            {installView.state === 'downloading' ? (
              <View style={styles.updateProgress}>
                <View style={styles.updateProgressTrack}>
                  <View
                    style={[
                      styles.updateProgressFill,
                      { width: `${Math.round(installView.ratio * 100)}%` as `${number}%` },
                    ]}
                  />
                </View>
                <View style={styles.updateProgressRow}>
                  <Text style={styles.updateHint}>
                    {installView.total > 0
                      ? `下载中 ${Math.round(installView.ratio * 100)}% · ${formatMB(
                          installView.received
                        )} / ${formatMB(installView.total)}`
                      : `已下载 ${formatMB(installView.received)}`}
                  </Text>
                  <Pressable onPress={onCancelInstall} hitSlop={12}>
                    <Text style={styles.updateLink}>取消</Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <>
                <Pressable
                  onPress={onInstall}
                  style={({ pressed }) => [styles.updateBtn, pressed && styles.pressed]}
                >
                  <Text style={styles.updateBtnText}>
                    {installView.state === 'installing' ? '正在打开安装器…' : '下载并安装'}
                  </Text>
                </Pressable>
                <Pressable onPress={onOpenUpdate} hitSlop={10} style={styles.updateAltHit}>
                  <Text style={styles.updateLink}>改用浏览器下载</Text>
                </Pressable>
              </>
            )}

            {installView.message ? (
              <Text style={styles.updateWarn}>{installView.message}</Text>
            ) : null}
            {installView.state === 'idle' && !installView.message ? (
              <Text style={styles.updateHint}>下载完直接弹出系统安装器；签名未变，课表数据保留。</Text>
            ) : null}
          </View>
        ) : (
          <ActionRow
            label="检查更新"
            value={
              updateStatus === 'checking'
                ? '正在检查…'
                : updateStatus === 'error'
                  ? '连接失败，点击重试'
                  : updateStatus === 'latest'
                    ? `已是最新 · 来自 ${sourceLabel(updateChecked.source)}`
                    : '点击检查'
            }
            onPress={onCheckUpdate}
          />
        )}

        <ActionRow
          label="导入诊断"
          value={importLog ? formatLogTime(importLog.at) : '暂无'}
          onPress={() => void handleExportLog()}
          last
        />
        <Text style={styles.note}>
          导入异常时点此行，导出最近一次抓取的页面结构，便于定位问题。
        </Text>
        {logNote ? <Text style={styles.noteDanger}>{logNote}</Text> : null}
        <Text style={styles.note}>
          课表仅保存在本机，不做上传。导入通过学校教务系统的网页进行，soyo 不接触账号密码。
        </Text>
      </Section>

      <Section title="支持">
        <ActionRow
          label="赞助 soyo"
          value="没有广告，也没有会员"
          onPress={onOpenSponsor}
          last
        />
      </Section>

      <Text style={styles.signature}>每天去哪，一眼即知。</Text>
    </ScrollView>
  );
}

const useStyles = themedStyles(({ colors, glassCard }) => StyleSheet.create({
  scroll: { flex: 1 },
  body: { paddingHorizontal: 16, paddingBottom: 20 },
  heading: { flexDirection: 'row', alignItems: 'center', minHeight: 50 },
  title: {
    fontSize: t.display,
    fontWeight: '700',
    color: colors.ink,
    letterSpacing: -0.7,
    marginBottom: 4,
  },
  section: {
    marginTop: 14,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 12,
    borderRadius: radius.card,
    ...glassCard,
  },
  sectionTitle: {
    fontSize: t.micro,
    fontWeight: '700',
    color: colors.inkSoft,
    letterSpacing: 1,
    marginBottom: 2,
  },
  sectionBody: {},
  kvRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 9,
  },
  kvLabel: { fontSize: t.meta, color: colors.inkSoft },
  kvRight: { flexDirection: 'row', alignItems: 'center' },
  kvValue: {
    fontSize: t.meta,
    color: colors.ink,
    fontWeight: '600',
    marginHorizontal: 8,
    fontVariant: ['tabular-nums'],
  },
  stepBtn: {
    // 视觉上是个 28dp 的小胶囊/小圆：之前为了够得着把按钮本身撑到 44dp，
    // 结果四块大白疙瘩怼在日期和「20 周」旁边，字又只有 11px，看着像空按钮。
    // 够手的是外面的 hitSlop（28 + 8×2 = 44），按钮自己不该长那么大。
    minWidth: 28,
    height: 28,
    paddingHorizontal: 8,
    borderRadius: radius.pill,
    // 浅主色底 + 细主色边：一眼是「可以加减」的控件，不是输入框
    backgroundColor: colors.primarySoft,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: {
    fontSize: 12,
    color: colors.primaryInk,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  /** −/＋ 这种纯符号：字大一号才撑得住 28dp 的圈子 */
  stepGlyph: { fontSize: 16, lineHeight: 18, color: colors.primaryInk, fontWeight: '600' },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    paddingVertical: 10,
  },
  rowRule: { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  actionLabel: { flex: 1, fontSize: t.body, color: colors.ink },
  /** 置灰的入口：文字退到第三级灰，只用来「还看得见但点不动」 */
  mutedLabel: { color: colors.inkFaint },
  actionValue: { fontSize: t.meta, color: colors.inkFaint, marginRight: 6 },
  chevron: { fontSize: 16, color: colors.inkFaint },
  dangerText: { color: colors.danger },
  armedRow: { backgroundColor: colors.dangerSoft, marginHorizontal: -10, paddingHorizontal: 10, borderRadius: 10 },
  testBtn: {
    marginTop: 14,
    alignSelf: 'flex-start',
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  testBtnText: { fontSize: t.meta, fontWeight: '700', color: colors.onPrimary },
  note: { marginTop: 8, fontSize: t.micro, lineHeight: 18, color: colors.inkFaint },
  noteDanger: { marginTop: 6, fontSize: t.micro, lineHeight: 18, color: colors.danger },
  updateBox: {
    marginTop: 10,
    padding: 14,
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
  },
  updateTitle: { fontSize: t.body, fontWeight: '700', color: colors.primaryInk },
  updateSource: { marginTop: 4, fontSize: t.micro, color: colors.inkSoft },
  updateNotes: {
    marginTop: 6,
    fontSize: t.micro,
    lineHeight: 18,
    color: colors.inkSoft,
  },
  updateBtn: {
    marginTop: 12,
    alignSelf: 'flex-start',
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  updateBtnText: { fontSize: t.meta, fontWeight: '700', color: colors.onPrimary },
  updateAltHit: { alignSelf: 'flex-start', marginTop: 10 },
  updateLink: { fontSize: t.meta, fontWeight: '600', color: colors.primaryInk },
  updateWarn: {
    marginTop: 10,
    fontSize: t.micro,
    lineHeight: 17,
    color: colors.danger,
  },
  updateProgress: { marginTop: 12 },
  updateProgressTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(16,21,28,0.12)',
    overflow: 'hidden',
  },
  updateProgressFill: { height: 6, borderRadius: 3, backgroundColor: colors.primary },
  updateProgressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  updateHint: { marginTop: 10, fontSize: t.micro, lineHeight: 17, color: colors.inkFaint },
  signature: {
    marginTop: 30,
    marginBottom: 8,
    textAlign: 'center',
    fontSize: t.micro,
    // inkFaint 压在这层浅底上只有 2.9:1（11px 小字更糊）；退一档到 inkSoft，4.9:1
    color: colors.inkSoft,
    letterSpacing: 1,
  },
  pressed: { opacity: 0.66 },
}));
