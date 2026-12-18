import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Constants from 'expo-constants';

import WebViewHost from './WebViewHost';
import { recordImportLog } from '../importLog';
import { themedStyles, useTheme } from '../theme';
import { safeTop } from '../safeArea';
import type { AppData, Semester, Term } from '../types';
import { mergeImport } from '../library';
import { Action, usePanelStyles } from './Panel';
import { Diff } from './LibraryPanel';
import {
  applyCaptured,
  cellsToRows,
  consumeMessage,
  describeMeta,
  emptyCapture,
  layoutTable,
  parseCourseBlocks,
  semesterFromCaptured,
  withSemesterStart,
  type CaptureState,
  type CapturedMessage,
  type DomTable,
  type HookMessage,
  type LaidCell,
} from '../webimport';
import { DIAG_SCRIPT, HOOK_SCRIPT, SCRAPE_SCRIPT } from './webImportScripts';

/**
 * 只留一条路：统一身份认证 → 登完自动跳回综合信息门户。
 *
 * 关键是 `service` 参数——不带它的话，CAS 登完只会停在「欢迎使用统一身份认证系统」
 * 那一页，哪儿也去不了（2026-11-07 在真机上遇到的就是这个）。
 */
const PORTAL = 'https://info.s.zzu.edu.cn/';
export const LOGIN_URL = `https://cas.s.zzu.edu.cn/cas/login?service=${encodeURIComponent(PORTAL)}`;

export interface WebImportSheetProps {
  visible: boolean;
  current: AppData;
  onClose: () => void;
  onImported: (term: Term) => void;
}

type ImportFailureKind = 'network' | 'login' | 'parse';

type ImportFailure = {
  kind: ImportFailureKind;
  detail: string;
};

/** 三种失败的标题、说明、按钮文案都不一样，组合成一张小卡片 */
const FAILURE_COPY: Record<ImportFailureKind, { title: string; hint: string; action: string }> = {
  network: {
    title: '页面无法打开',
    hint: '可能网络异常，或学校门户暂不可用。',
    action: '重新加载',
  },
  login: {
    title: '登录已失效',
    hint: '门户已退回登录页，请重新登录。',
    action: '重新登录',
  },
  parse: {
    title: '已获取页面，但未能解析课程',
    hint: '表格结构与预期不符，可重试或导出诊断日志。',
    action: '重试',
  },
};

/** 单元格文字压成一行，太长的截断 */
function clip(value: unknown, max: number): string {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (!text) return '·';
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

/** [5,6,7,8,10] → "5-8,10"，日志里看周次比一长串数字直观 */
function compactWeeks(weeks: number[]): string {
  const sorted = [...new Set(weeks)].sort((a, b) => a - b);
  const parts: string[] = [];
  for (let i = 0; i < sorted.length; i += 1) {
    let end = i;
    while (end + 1 < sorted.length && sorted[end + 1] === sorted[end] + 1) end += 1;
    parts.push(end > i ? `${sorted[i]}-${sorted[end]}` : `${sorted[i]}`);
    i = end;
  }
  return parts.join(',');
}

const WEEK_LABELS = ['一', '二', '三', '四', '五', '六', '日'];

/**
 * 把抓到的表格摊平成可读的结构摘要。
 *
 * 导入错位时最需要两样东西并排看：每行到底给了几格、哪一格跨了几列，
 * 以及解析器把每一格判成了「周几、第几行」。只看其中一边，分不清是
 * 页面结构怪还是我们的列映射错。
 */
function describeGrid(
  tables: DomTable[],
  laid: LaidCell[][],
  rowCounts: number[],
): string[] {
  const lines: string[] = [];
  tables.slice(0, 4).forEach((table, index) => {
    const rows = table.rows ?? [];
    lines.push(`表${index + 1}：${rows.length} 行，解析出 ${rowCounts[index] ?? 0} 条`);
    rows.forEach((row, rowIndex) => {
      const parts = row.map((cell) => {
        const span = `${(cell.colspan ?? 1) > 1 ? `c${cell.colspan}` : ''}${
          (cell.rowspan ?? 1) > 1 ? `r${cell.rowspan}` : ''
        }`;
        const title = String(cell.title ?? '').replace(/\s+/g, ' ').trim();
        const titleMark = title ? `~${clip(title, 40)}` : '';
        return `${clip(cell.text, 16)}${span ? `(${span})` : ''}${titleMark}`;
      });
      lines.push(`  r${rowIndex}: ${parts.join(' | ')}`);
    });
    const cells = laid[index] ?? [];
    if (cells.length > 0) {
      lines.push('  — 逐格落位 —');
      for (const cell of cells) {
        const blocks = parseCourseBlocks(cell.text);
        const parsed =
          blocks.length === 0
            ? '→ 解析不出课名（这一格会被整格丢掉）'
            : blocks
                .map((block) => {
                  const weeks = block.sessions
                    .map((session) => (session.weeks.length > 0 ? compactWeeks(session.weeks) : '全'))
                    .join('/');
                  const periods = block.sessions
                    .map((session) =>
                      session.startPeriod === undefined
                        ? '按格子'
                        : `${session.startPeriod}-${session.endPeriod ?? session.startPeriod}`,
                    )
                    .join('/');
                  return `${block.name || '(无名)'}[${weeks || '全'}周 ${periods || '按格子'}节]`;
                })
                .join(' ');
        lines.push(
          `  周${cell.weekday} 行${cell.row ?? '?'} 跨${cell.span ?? 1}: ${clip(cell.text, 120)} ${parsed}`,
        );
      }
    }
  });
  return lines;
}

export default function WebImportSheet({
  visible,
  current,
  onClose,
  onImported,
}: WebImportSheetProps) {
  const styles = useStyles();
  const ui = usePanelStyles();
  const { colors } = useTheme();
  const { semester } = current;
  const [incoming, setIncoming] = useState<ReturnType<typeof applyCaptured>>();
  const [preserve, setPreserve] = useState(true);
  const original = current.history?.find((term) => term.semester.startDate === incoming?.semester.startDate) ?? current;
  const preview = useMemo(() => incoming && mergeImport(original, incoming, preserve),
    [original, incoming, preserve]);
  const topPad = safeTop();
  const [capture, setCapture] = useState<CaptureState>(emptyCapture);
  /** 当前要打开的地址；换地址靠给 WebView 换 key 重挂 */
  const [url, setUrl] = useState(LOGIN_URL);
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  /** 抓不到课表时的排查线索：页面发过哪些请求 */
  const [logs, setLogs] = useState<string[]>([]);
  /** 抓到的表格结构快照。几十行、还要横向看，日志区塞不下，单独收一份 */
  const [diag, setDiag] = useState<string[]>([]);
  /** 从页面正文里读到的学期起点（比 App 里的示例学期准） */
  const [usedSemester, setUsedSemester] = useState<Semester | undefined>(undefined);
  /**
   * 失败按类别记下来：网络、登录态、解析三种对用户的处置完全不一样，
   * 混成一行「失败了」用户不知道下一步该干嘛。
   */
  const [failure, setFailure] = useState<ImportFailure | null>(null);
  /** 换一个值就能让 WebView 重新挂载，等于「在同一地址上重试」 */
  const [reloadNonce, setReloadNonce] = useState(0);
  const webRef = useRef<any>(null);
  const scrapeTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  /** 有没有真的抄到过课表；没有的话收尾时自动跑一次诊断 */
  const foundRef = useRef(false);
  /** 最后一次真实看到过的页面/请求地址；诊断里写「地址」靠它，不能写死登录页 */
  const lastSeenUrl = useRef(LOGIN_URL);
  /** 连续几轮「读到表格结构但解析不出课程」：满两轮就报失败，不必等满 20 次 */
  const emptyRounds = useRef(0);

  const stopScrape = useCallback(() => {
    if (scrapeTimer.current) {
      clearInterval(scrapeTimer.current);
      scrapeTimer.current = null;
    }
  }, []);

  /**
   * 课表藏在 iframe 里，切页不会触发外层的 onLoadEnd，
   * 所以加载完后隔一会儿再抄一次，最多抄 20 次（约 50 秒）。
   * 一次都没抄到的话，最后自动跑一次诊断，把结构留在诊断里。
   */
  const startScrape = useCallback(() => {
    stopScrape();
    foundRef.current = false;
    let tries = 0;
    const run = () => {
      webRef.current?.injectJavaScript?.(SCRAPE_SCRIPT);
      tries += 1;
      if (tries < 20) return;
      stopScrape();
      if (!foundRef.current) {
        webRef.current?.injectJavaScript?.(DIAG_SCRIPT);
        // 抄满 20 次还是空的：不能只留一行日志，得让用户看见「没抓到」并给重试
        setFailure({ kind: 'parse', detail: '连续 20 次抄取都没有读到课表表格' });
      }
    };
    run();
    scrapeTimer.current = setInterval(run, 2500);
  }, [stopScrape]);

  useEffect(() => stopScrape, [stopScrape]);

  const reset = useCallback(() => {
    setIncoming(undefined);
    setPreserve(true);
    stopScrape();
    foundRef.current = false;
    setCapture(emptyCapture());
    setProgress(0);
    setLogs([]);
    setDiag([]);
    setUsedSemester(undefined);
    setFailure(null);
    setBusy(false);
    lastSeenUrl.current = LOGIN_URL;
    emptyRounds.current = 0;
    setUrl(LOGIN_URL);
  }, [stopScrape]);

  /**
   * 「重新开始」：除了清状态，还得让 WebView 真的重新加载一次。
   * reset 把 url 写回同一个 LOGIN_URL、reloadNonce 不动时 key 不变，页面不会重新加载，
   * 停掉的抓取轮询也就不会因为 onLoadEnd 再启动 —— 按钮按下去像是没反应。
   */
  const restart = useCallback(() => {
    reset();
    setReloadNonce((n) => n + 1);
  }, [reset]);

  /**
   * 关掉导入页要连状态一起清。
   *
   * 这个弹层常驻挂载，reset() 原来只在「重新开始」和「应用」时跑：
   * 上次抓到一半关掉、再打开时数据还在，还没抓就能把上一次的课表整份应用进去。
   */
  const handleClose = useCallback(() => {
    reset();
    onClose();
  }, [onClose, reset]);

  // 每次打开也先归零：兜住「点了系统返回键」这类没走关闭按钮的路径
  useEffect(() => {
    if (visible) reset();
  }, [visible, reset]);

  const pushLog = useCallback((line: string) => {
    setLogs((prev) => {
      const next = [...prev, line];
      return next.length > 60 ? next.slice(next.length - 60) : next;
    });
  }, []);

  const handleMessage = useCallback(
    (data: string) => {
      let message: HookMessage | null = null;
      try {
        const parsed = JSON.parse(data) as HookMessage;
        if (parsed && typeof parsed.kind === 'string') message = parsed;
      } catch {
        message = null;
      }
      if (!message) return;

      if (message.kind === 'meta') {
        if (message.url) lastSeenUrl.current = message.url;
        pushLog(describeMeta(message));
        return;
      }
      if (message.kind === 'diag') {
        setLogs((prev) => [...prev, '— 诊断 —', ...message.text.split('\n')]);
        return;
      }
      if (message.kind === 'dom') {
        const usedSemester = withSemesterStart(semester, message.text ?? '');
        const tables = message.tables ?? [];
        const laidTables: LaidCell[][] = [];
        const rowCounts: number[] = [];
        const collected: ReturnType<typeof cellsToRows> = [];
        for (const table of tables) {
          const laid = layoutTable(table as DomTable);
          laidTables.push(laid);
          if (laid.length === 0) {
            rowCounts.push(0);
            continue;
          }
          const rows = cellsToRows(laid, usedSemester);
          rowCounts.push(rows.length);
          collected.push(...rows);
        }
        // 结构快照整份存下来，日志面板只留一句提示
        const preview = collected.length > 0 ? applyCaptured(collected, usedSemester) : undefined;
        const previewLines = preview
          ? [
              `— 入库结果（${preview.courses.length} 门）—`,
              ...preview.courses.map(
                (course) =>
                  `  周${WEEK_LABELS[course.weekday - 1] ?? course.weekday} ${course.periodStart}-${course.periodEnd} 节 · ${course.name} · ${course.weeks.length} 周（${compactWeeks(course.weeks) || '无'}）`,
              ),
            ]
          : ['— 入库结果：0 门 —'];
        setDiag([
          `soyo 导入诊断 · ${Constants.expoConfig?.version ?? '?'}`,
          `时间：${new Date().toLocaleString()}`,
          `地址：${lastSeenUrl.current}`,
          `学期：${usedSemester?.name ?? semester.name} 起 ${usedSemester?.startDate ?? semester.startDate} 共 ${usedSemester?.totalWeeks ?? semester.totalWeeks} 周`,
          `页面正文长度：${(message.text ?? '').length}`,
          `含实验开关：${message.lab ?? '未知'}`,
          '— 表格结构 —',
          ...describeGrid(tables, laidTables, rowCounts),
          ...previewLines,
        ]);
        pushLog(`表格结构：${rowCounts.join(' / ') || '无'} 条`);
        if (collected.length === 0) {
          // 原来这里直接 return，页面结构对不上时用户只看到「已收到响应」，没有任何下一步
          emptyRounds.current += 1;
          if (emptyRounds.current >= 2) {
            setFailure({ kind: 'parse', detail: '读到表格结构，但没有解析出任何课程行' });
          }
          return;
        }
        foundRef.current = true;
        emptyRounds.current = 0;
        stopScrape();
        setFailure(null);
        setUsedSemester(usedSemester);
        const body = JSON.stringify({ rows: collected });
        setCapture((prev) => consumeMessage(prev, { kind: 'body', url: 'dom', body }));
        return;
      }
      setUsedSemester(undefined);
      setCapture((prev) => consumeMessage(prev, message as CapturedMessage));
    },
    // url 不再进依赖：诊断里的「地址」改由 lastSeenUrl（ref）提供，跟着请求走才是真地址
    [pushLog, semester, stopScrape],
  );

  const handleApply = useCallback(() => {
    if (capture.rows.length === 0) return;
    setBusy(true);
    try {
      const fallback = semesterFromCaptured(capture.semesters, capture.rows);
      const result = applyCaptured(capture.rows, usedSemester ?? fallback);
      // 抓到了行不等于解析得出课：日期/节次全不合法时会得到 0 门课。
      // 那时不能 reset + onImported(空课表) 把原课表整份盖掉 —— 当解析失败处理，留住现场。
      if (result.courses.length === 0) throw new Error('没有解析出可导入的课程，请检查抓到的记录');
      stopScrape();
      setIncoming(result);
    } catch (error) {
      // 抓到数据却读不成课程：单独一类，重试就是再解析一遍
      setFailure({
        kind: 'parse',
        detail: error instanceof Error ? error.message : String(error),
      });
    } finally {
      setBusy(false);
    }
  }, [capture, stopScrape, usedSemester]);

  /** 页面本身打不开（断网 / 门户挂了），WebView 会直接报错 */
  const handleWebError = useCallback((description: string) => {
    setFailure({ kind: 'network', detail: description || '页面加载失败' });
  }, []);

  /**
   * HTTP 层失败。WebView 会对子资源（图标、脚本）也报这个，
   * 所以只认「登录态失效」和「服务器挂了」两种，别的当噪音放掉。
   */
  const handleHttpError = useCallback((status: number) => {
    if (status === 401 || status === 403) {
      setFailure({ kind: 'login', detail: `门户返回了 HTTP ${status}` });
      return;
    }
    if (status >= 500) {
      setFailure({ kind: 'network', detail: `门户返回了 HTTP ${status}` });
    }
  }, []);

  /** 三种失败的补救动作不一样：重载页面 / 回登录页 / 再解析一次 */
  const retryFailure = useCallback(() => {
    const kind = failure?.kind;
    if (!kind) return;
    // 解析失败且手里真有行：重解析一遍。一行都没抓到（20 次超时 / 读空表）时
    // handleApply 会立刻 return，那个「重试」是空操作 —— 这种要重新加载再抓。
    if (kind === 'parse' && capture.rows.length > 0) {
      handleApply();
      return;
    }
    setFailure(null);
    if (kind === 'login') {
      setUrl(LOGIN_URL);
    }
    setReloadNonce((n) => n + 1);
  }, [failure?.kind, handleApply, capture.rows.length]);

  /**
   * 诊断快照留档：导入页不再摆日志面板，用户真要看现场，
   * 去「设置 → 关于 → 导入诊断」导出。结构快照 + 请求日志一起收。
   */
  useEffect(() => {
    // 只在抓取结束、诊断快照成型时落一次盘。日志是一条条涨的，跟着写会在页面加载时
    // 每来一个请求就写一次文件（审查实测），完全没必要。
    if (diag.length === 0) return;
    void recordImportLog([...diag, '— 抓取日志 —', ...logs]);
  }, [diag, logs]);

  const statusText = useMemo(() => {
    if (capture.rows.length > 0) {
      return `已获取 ${capture.rows.length} 条课表记录`;
    }
    if (capture.hits > 0) {
      return '已收到响应，未包含课表数据';
    }
    if (logs.length > 0) {
      return `已捕获 ${logs.length} 个请求，尚未识别课表`;
    }
    return '登录后进入「我的课表」，将自动抓取。';
  }, [capture, logs.length]);

  /** 还没抓到任何东西：这时候「重新开始」按下去什么也不会变，直接禁用 */
  const nothingYet =
    capture.rows.length === 0 &&
    capture.hits === 0 &&
    logs.length === 0 &&
    diag.length === 0 &&
    progress === 0;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      statusBarTranslucent
      onRequestClose={preview ? () => setIncoming(undefined) : handleClose}
    >
      <View style={[styles.root, { paddingTop: topPad }]}>
        <View style={styles.topBar}>
          <Pressable onPress={handleClose} hitSlop={10} style={styles.topBtn}>
            <Text style={styles.topBtnText}>关闭</Text>
          </Pressable>
          <Text style={styles.title}>网页导入</Text>
          <Pressable
            onPress={restart}
            disabled={nothingYet}
            hitSlop={10}
            style={[styles.topBtn, nothingYet && styles.topBtnDisabled]}
          >
            <Text style={styles.topBtnText}>重新开始</Text>
          </Pressable>
        </View>

        {progress > 0 && progress < 1 ? (
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${Math.round(progress * 100)}%` }]} />
          </View>
        ) : null}

        <View style={styles.webWrap}>
          <WebViewHost
            key={`${url}#${reloadNonce}`}
            webRef={webRef}
            source={url}
            injectedJavaScriptBeforeContentLoaded={HOOK_SCRIPT}
            onMessage={handleMessage}
            onLoadProgress={(value) => setProgress(value)}
            onError={handleWebError}
            onHttpError={handleHttpError}
            onLoadEnd={() => {
              // 课表页是直出的 HTML，没有请求可钩——加载完直接抄表格，
              // 之后每 2.5 秒再抄一次（iframe 里的页面切换不会触发这里）。
              startScrape();
            }}
            style={styles.web}
          />
        </View>

        {failure ? (
          <View style={styles.failPanel}>
            <View style={styles.failText}>
              <Text style={styles.failTitle}>{FAILURE_COPY[failure.kind].title}</Text>
              <Text style={styles.failDetail} numberOfLines={3}>
                {failure.detail ? `${failure.detail} · ` : ''}
                {FAILURE_COPY[failure.kind].hint}
              </Text>
            </View>
            <Pressable onPress={retryFailure} hitSlop={8} style={styles.failBtn}>
              <Text style={styles.failBtnText}>{FAILURE_COPY[failure.kind].action}</Text>
            </Pressable>
          </View>
        ) : null}

        <View style={styles.footer}>
          <View style={styles.footerText}>
            <Text style={styles.status} numberOfLines={2}>
              {statusText}
            </Text>
            <Text style={styles.statusHint}>导入异常时，可在「设置 → 关于」导出诊断</Text>
          </View>
          <Pressable
            onPress={handleApply}
            disabled={capture.rows.length === 0 || busy}
            style={[
              styles.applyBtn,
              (capture.rows.length === 0 || busy) && styles.applyBtnDisabled,
            ]}
          >
            {busy ? (
              <ActivityIndicator color={colors.surface} />
            ) : (
              <Text style={styles.applyText}>核对变化</Text>
            )}
          </Pressable>
        </View>
        {preview && (
          <View style={[StyleSheet.absoluteFill, styles.root, { paddingTop: topPad + 12 }]}>
            <View style={styles.topBar}>
              <Text style={styles.title}>导入前核对</Text>
              <Pressable onPress={() => setIncoming(undefined)} hitSlop={10}>
                <Text style={styles.topBtnText}>返回网页</Text>
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={[ui.body, { paddingBottom: 48 }]}>
              {original !== current && <Text style={ui.text}>这个学期已在历史中。原记录会保留为上一版，当前学期将归档。</Text>}
              {original.semester.startDate === preview.semester.startDate && !!original.courses.length && <>
                <Action label={preserve ? '✓ 保留手填课程和本地修改' : '用教务课表替换全部课程'} run={() => setPreserve(!preserve)} />
                <Text style={ui.small}>点上方可切换方式。保留时沿用课程颜色和本版本起记录的手动编辑。旧版本的其他改动请核对下方变化。</Text>
              </>}
              {!!incoming?.skipped && <Text style={ui.error}>有 {incoming.skipped} 条记录的日期或节次不在有效范围，已跳过。请核对学期与课表完整性。</Text>}
              <Diff before={original} after={preview} />
              <Action primary label="确认导入" run={() => { onImported(preview); handleClose(); }} />
            </ScrollView>
          </View>
        )}
      </View>
    </Modal>
  );
}

const useStyles = themedStyles(({ colors }) => StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  topBar: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    backgroundColor: colors.glassDeep,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  topBtn: {
    minWidth: 44,
  },
  /** 禁用态只压下去一档亮度，字号与位置都不动，点不动的时候看着也不像坏了 */
  topBtnDisabled: {
    opacity: 0.45,
  },
  topBtnText: {
    fontSize: 14,
    color: colors.link,
    fontWeight: '600',
  },
  title: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.ink,
  },
  progressTrack: {
    height: 2,
    backgroundColor: colors.line,
  },
  progressFill: {
    height: 2,
    backgroundColor: colors.primary,
  },
  webWrap: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  web: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: colors.glassDeep,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
    gap: 12,
  },
  footerText: {
    flex: 1,
  },
  status: {
    fontSize: 12,
    color: colors.inkSoft,
  },
  statusHint: {
    marginTop: 3,
    fontSize: 10.5,
    color: colors.inkFaint,
  },
  failPanel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 12,
    marginBottom: 10,
    paddingVertical: 11,
    paddingHorizontal: 13,
    borderRadius: 14,
    backgroundColor: colors.dangerSoft,
  },
  failText: { flex: 1 },
  failTitle: { fontSize: 13, fontWeight: '700', color: colors.danger },
  failDetail: { fontSize: 12, color: colors.ink, marginTop: 3, lineHeight: 18 },
  failBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: colors.danger,
  },
  failBtnText: { fontSize: 12, fontWeight: '600', color: colors.onPrimary },
  applyBtn: {
    minWidth: 112,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    paddingHorizontal: 16,
  },
  applyBtnDisabled: {
    backgroundColor: colors.disabled,
  },
  applyText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.onPrimary,
  },
}));
