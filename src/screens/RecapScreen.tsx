import { type ComponentRef, type ReactNode, type RefObject, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Modal,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { Course, Semester, WEEKDAY_LABELS, Weekday } from '../types';
import { buildRecap, hasRecap, RecapStats } from '../recap';
import { dateOf, datesOfWeek, periodSlot, weekOfDate } from '../schedule';
import { radius, shadow, type as t, themedStyles, useTheme } from '../theme';
import { safeBottom, safeTop } from '../safeArea';
import type { Campus } from '../campus';
import { CampusPicture } from '../components/CampusScene';
import { MarkerHighlight, type MarkerRow } from '../components/MarkerHighlight';
import { useAndroidBack } from '../hooks/useAndroidBack';

/** 学期回顾：九页横向翻页，最后一页是分享卡。
 *  view-shot 用 require 兜底；expo-file-system 只动态 import（静态引会把网页版刷白，见 apkUpdate）。
 *  样式表叫 s：文件卡在 20KB，每个引用省五个字节。 */

const PAGE_COUNT = 9;
const INDEXES = Array.from({ length: PAGE_COUNT }, (_, i) => i);
const PAD = 24;
type CardRef = RefObject<ComponentRef<typeof View> | null>;

function loadViewShot(): { captureRef: (target: unknown, options?: Record<string, unknown>) => Promise<string> } | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('react-native-view-shot');
  } catch {
    return null;
  }
}

const md = (date: Date) => `${date.getMonth() + 1} 月 ${date.getDate()} 日`;
const weekdayName = (index: number) => `周${WEEKDAY_LABELS[(index + 1) as Weekday]}`;
const dayRange = (dates: Date[]) =>
  dates.length === 0 ? '' : `${md(dates[0])} – ${md(dates[dates.length - 1])}`;

interface Props {
  campus: Campus;
  visible: boolean;
  semester: Semester;
  courses: Course[];
  onClose: () => void;
}

export function RecapScreen({ campus, visible, semester, courses, onClose }: Props) {
  const s = useStyles();
  const { width, height } = useWindowDimensions();
  const stats = useMemo(() => buildRecap(semester, courses), [semester, courses]);
  const [page, setPage] = useState(0);
  /** 列表实际高度：每页照它撑满，不靠百分比去猜 */
  const [stageH, setStageH] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveHint, setSaveHint] = useState('');
  const listRef = useRef<FlatList<number>>(null);
  const cardRef = useRef<ComponentRef<typeof View> | null>(null);
  const canShare = Platform.OS !== 'web';

  useEffect(() => {
    if (!visible) return;
    setPage(0);
    setSaveHint('');
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [visible]);

  const go = (next: number) => {
    const target = Math.max(0, Math.min(PAGE_COUNT - 1, next));
    setPage(target);
    listRef.current?.scrollToOffset({ offset: target * width, animated: true });
  };

  const onMomentumEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    setPage(Math.max(0, Math.min(PAGE_COUNT - 1, Math.round(event.nativeEvent.contentOffset.x / width))));
  };

  /**
   * 返回上一页，第 1 页才关掉回顾。
   *
   * 两个入口都走它：这一层是 Modal，安卓的原生对话框会先把返回键吃掉、回调 onRequestClose，
   * 而系统返回键那条路归 useAndroidBack。以前 onRequestClose 直接 onClose，
   * 翻到第 4 页按一下返回就整段跳回课表。
   */
  const handleBack = () => {
    if (!visible) return false;
    if (page > 0) {
      go(page - 1);
      return true;
    }
    onClose();
    return true;
  };

  useAndroidBack(handleBack);

  const saveImage = async () => {
    if (saving) return;
    setSaving(true);
    setSaveHint('');
    try {
      const shot = loadViewShot();
      if (!shot) {
        setSaveHint('没有截图模块，截屏也能发');
        return;
      }
      const captured = await shot.captureRef(cardRef, { format: 'png', quality: 1, result: 'tmpfile' });
      const { File, Paths } = await import('expo-file-system');
      try {
        const target = new File(Paths.cache, 'soyo-recap.png');
        if (target.exists) target.delete();
        await new File(captured).copy(target);
        // 安卓的 Share.share 只发 text/plain，带不上图片；图片要走 expo-sharing 的
        // FileProvider content:// 分享面板（iOS 同一个入口，顺带保留「存到相册」）。
        const Sharing = await import('expo-sharing');
        if (!(await Sharing.isAvailableAsync())) {
          setSaveHint('这台设备不支持分享图片，截屏也能发');
          return;
        }
        await Sharing.shareAsync(target.uri, {
          mimeType: 'image/png',
          UTI: 'public.png',
          dialogTitle: '分享我的学期回顾',
        });
      } finally {
        // view-shot 每次 captureRef 都在缓存里落一个新的临时文件，复制完就删，别让它越堆越多
        try {
          const temp = new File(captured);
          if (temp.exists) temp.delete();
        } catch {
          // 删不掉不影响这次分享，下次清缓存会被带走
        }
      }
    } catch {
      setSaveHint('生成失败，截屏也能发');
    } finally {
      setSaving(false);
    }
  };

  // 调用方已用 hasRecap 挡过，这里再兜一层：空回顾没有可翻的内容
  if (!hasRecap(stats)) return null;

  const big = Math.min(104, Math.round(width * 0.267));
  const earlyWeeks = new Set(stats.earlyWeeks);
  const busiestPeak = stats.busiestWeekDays.indexOf(Math.max(...stats.busiestWeekDays));
  const earlyPeak = stats.earlyWeekdays.indexOf(Math.max(...stats.earlyWeekdays));
  const dot = Math.floor((Math.min(width - PAD * 2, 282) - 64) / 9);
  const streakStart = periodSlot(semester.periods, stats.streakStartPeriod);
  const streakEnd = periodSlot(semester.periods, stats.streakEndPeriod);
  const streakDay = dateOf(stats.streakWeek, stats.streakWeekday ?? 1, semester);
  const streakSubjects = new Set(stats.streakCourses.filter(Boolean));

  // 学期走到第几周：weekOfDate 在开学前是 0 或负数、学期结束后大于总周数
  const totalWeeks = stats.weekCounts.length;
  const nowWeek = weekOfDate(new Date(), semester);
  // 只把上完的整周算进「已上」：当前这一周还没走完
  const doneWeeks = Math.max(0, Math.min(totalWeeks, nowWeek - 1));
  const doneSessions = stats.weekCounts.slice(0, doneWeeks).reduce((sum, n) => sum + n, 0);
  const remainingWeeks = totalWeeks - doneWeeks;
  const inProgress = nowWeek > 0 && nowWeek <= totalWeeks;
  const finished = nowWeek > totalWeeks;
  // 学期没结束时，统计口径里的总课时是「排了多少」而不是「已经上了多少」
  const counting = finished || (inProgress && doneSessions > 0);
  // 有课的几周课时全一样时，既没有「最轻的一周」也没有「最忙的一周」，两句话并读会打架
  const flatWeeks = stats.lightestWeekCount === stats.busiestWeekCount;
  const hasStreak = stats.longestStreak > 1;
  // 点阵只有一种颜色（全亮 / 全灭）时就别摆图例了，那条图注会变成一句假话
  const dotsNone = stats.earlyWeeks.length === 0;
  const dotsAll = stats.earlyWeeks.length >= totalWeeks;
  // 并列第一时不写「第二多」，同一档的教室要说成「并列」
  const roomTies = stats.rooms.filter(
    (room) => room.count === stats.topRoomCount && room.name !== stats.topRoom
  );
  const roomTail =
    roomTies.length > 0
      ? `并列最多的还有 ${roomTies.map((room) => room.name).join('、')}，也是 ${stats.topRoomCount} 节。`
      : stats.rooms[1]
        ? `第二多的是 ${stats.rooms[1].name}，${stats.rooms[1].count} 节。`
        : '';
  // 分享卡的格子跟着卡片一起长：卡片占满可用高度后，27px 的号码在格子里会显得空
  const numSize = Math.round(Math.min(40, Math.max(27, height * 0.046)));
  const coverLabel = inProgress
    ? `${semester.name} · 第 1–${totalWeeks} 周 · 还剩 ${remainingWeeks} 周`
    : `${semester.name} · 第 1–${totalWeeks} 周`;
  const coverRows: MarkerRow[] = [
    counting
      ? {
          before: finished ? '这学期你上了 ' : '到现在上了 ',
          word: `${finished ? stats.totalSessions : doneSessions} 节课`,
        }
      : { before: '这学期排了 ', word: `${stats.totalSessions} 节课` },
    {
      before: '里头有 ',
      word: `${stats.earlyCount} 次早八`,
      after: `，最忙一周 ${stats.busiestWeekCount} 节`,
      mark: 'wave',
    },
  ];

  /** 第 2–6 页共用一张版式：小标题 + 大数字 + 一句话 + 这块图 */
  const slides: Slide[] = [
    {
      // 学期没走完时这一格是「排了多少」，标签得跟着口径走
      label: counting ? '整个学期排了' : '这学期一共',
      value: stats.totalSessions,
      unit: '节',
      say: `有课的 ${stats.totalWeeksWithClass} 周里，平均每周 ${stats.avgPerWeek} 节。${
        flatWeeks
          ? '每周课时都一样，没有哪一周更轻松。'
          : `最轻的一周是第 ${stats.lightestWeek} 周，${stats.lightestWeekCount} 节。`
      }`,
      extra: (
        <>
          <Bars counts={stats.weekCounts} highlight={stats.busiestWeek - 1} height={70} gap={4} />
          <Axis left="第 1 周" right={`第 ${totalWeeks} 周`} />
        </>
      ),
    },
    {
      label: '最忙的一周',
      value: stats.busiestWeekCount,
      unit: '节',
      say: `第 ${stats.busiestWeek} 周，${dayRange(datesOfWeek(stats.busiestWeek, semester))}。${weekdayName(busiestPeak)}最多，${stats.busiestWeekDays[busiestPeak]} 节。`,
      extra: (
        <>
          <Bars counts={stats.busiestWeekDays} highlight={busiestPeak} height={88} gap={10} />
          <Axis left="周一" right="周日" />
        </>
      ),
    },
    {
      // 作息表第 1 节就是 08:00（src/seed.ts），统计的正是这一节，所以叫「早八」而不是「八点前」
      label: '早八',
      value: stats.earlyCount,
      unit: '次',
      say:
        stats.earlyCount > 0
          ? `从第 1 节开始的课都算早八。${weekdayName(earlyPeak)}最多，${stats.earlyWeekdays[earlyPeak]} 次。`
          : '课表里没排第 1 节的课，可以睡到自然醒。',
      extra: (
        <>
          <View style={s.grid}>
            {stats.weekCounts.map((_, week) => (
              <View
                key={week}
                style={[s.dotCell, { width: dot, height: dot }, earlyWeeks.has(week + 1) && s.dotCellOn]}
              />
            ))}
          </View>
          <Text style={s.label}>
            {dotsNone
              ? '一格一周，这学期没有早八'
              : dotsAll
                ? '一格一周，每周都有早八'
                : '一格一周，深色 = 有早八'}
          </Text>
        </>
      ),
    },
    {
      label: '去得最多的教室',
      value: stats.topRoom || '还没记地点',
      small: true,
      say: stats.topRoom ? `这学期有 ${stats.topRoomCount} 节课在这里。${roomTail}` : '课表里没填教室，补上地点再来看。',
      extra:
        stats.rooms.length > 0 ? (
          <View style={s.list}>
            {stats.rooms.map((room, rank) => (
              <View key={room.name} style={[s.row, rank === 0 && s.rowOn]}>
                <Text style={s.rowName}>{room.name}</Text>
                <Text style={s.rowMeta}>{`${room.count} 节`}</Text>
              </View>
            ))}
          </View>
        ) : null,
    },
    {
      label: '最长的一口气',
      // 最长连堂不到 2 节就不是连堂，写成「1 节连堂」等于自己造了个不存在的概念
      value: hasStreak ? stats.longestStreak : '没有连堂',
      unit: hasStreak ? '节连堂' : undefined,
      small: !hasStreak,
      say:
        hasStreak
          ? `${md(streakDay)}${weekdayName((stats.streakWeekday ?? 1) - 1)}，${streakStart?.start ?? ''} 到 ${streakEnd?.end ?? ''}，${
              streakSubjects.size > 1 ? `这口气里有 ${streakSubjects.size} 门课。` : '同一门课连上。'
            }`
          : '这学期没有连堂，最长就是单独一节。',
      extra: hasStreak ? (
        <View style={s.list}>
          {stats.streakCourses.slice(0, 6).map((name, offset) => {
            const period = stats.streakStartPeriod + offset;
            const slot = periodSlot(semester.periods, period);
            return (
              <View key={period} style={s.row}>
                <Text style={s.rowName}>{name || '—'}</Text>
                <Text style={s.rowMeta}>{slot ? `${slot.start} – ${slot.end}` : `第 ${period} 节`}</Text>
              </View>
            );
          })}
          {stats.streakCourses.length > 6 ? (
            <Text style={s.more}>等 {stats.longestStreak} 节</Text>
          ) : null}
        </View>
      ) : null,
    },
    {
      label: '学期热力图',
      value: stats.fullDays,
      unit: '天满课',
      say: '每天所有节次都排上课算满课。每列是一周，从周一到周日，颜色越深，课越满。',
      extra: <Heatmap stats={stats} />,
    },
    {
      label: '课程分布',
      value: stats.bySubject.length,
      unit: '门课',
      say: '按课名合并，连堂算一次。看看哪些课陪你度过了这学期。',
      extra: <View style={{ gap: 12 }}>{stats.bySubject.map(({ name, count }) => (
        <View key={name} style={{ gap: 4 }}>
          <Axis left={name} right={count + ' 次'} />
          <View style={[s.subjectBar, { width: `${100 * count / stats.bySubject[0].count}%` }]} />
        </View>
      ))}</View>,
    },
  ];

  const renderPage = (index: number) => {
    if (index === 0) {
      const heroW = Math.min(480, width - PAD * 2);
      return (
        <View style={s.center}>
          <View style={[s.hero, { width: heroW }]}>
            <CampusPicture campus={campus} />
          </View>
          <View style={s.coverBody}>
            <Text style={s.label}>{coverLabel}</Text>
            <Text style={[s.coverTitle, { fontSize: Math.min(52, Math.round(width * 0.133)) }]}>这学期的你</Text>
            <MarkerHighlight rows={coverRows} caption="点一下重画 · 翻完约 30 秒，最后一张能发朋友圈" />
          </View>
        </View>
      );
    }

    if (index < PAGE_COUNT - 1) return <StatPage slide={slides[index - 1]} big={big} />;

    return (
      <View style={s.share}>
        <ShareCard
          stats={stats}
          semester={semester}
          width={width - PAD * 2}
          numSize={numSize}
          cardRef={cardRef}
        />
        <Text style={s.hint}>
          {canShare ? '点「存为图片」发到微信，也可以截屏' : '长按卡片保存，或截图发出去'}
        </Text>
      </View>
    );
  };

  return (
    <Modal
      visible={visible}
      animationType="fade"
      onRequestClose={() => {
        handleBack();
      }}
      statusBarTranslucent
    >
      <View style={[s.root, { backgroundColor: campus.paper }]}>

        <View style={[s.topbar, { paddingTop: safeTop() }]}>
          <Pressable focusable={false} onPress={handleBack} hitSlop={10} style={s.iconBtn}><Text style={s.back}>‹</Text></Pressable>
          <View style={{ flex: 1 }} />
          <Pressable focusable={false} onPress={() => go(page === PAGE_COUNT - 1 ? 0 : PAGE_COUNT - 1)} hitSlop={10} style={s.iconBtn}><Text style={s.skip}>{page === PAGE_COUNT - 1 ? '重看' : '跳过'}</Text></Pressable>
        </View>

        <View style={s.stage} onLayout={(event) => setStageH(Math.round(event.nativeEvent.layout.height))}>
          <FlatList
            ref={listRef}
            data={INDEXES}
            keyExtractor={(item) => `${item}`}
            horizontal
            pagingEnabled
            onMomentumScrollEnd={onMomentumEnd}
            renderItem={({ item }) => (
              <View style={[s.page, { width, height: stageH || undefined }]}>
                {/* 每页照列表高度撑满，内容比它高时自己往下滚（9 页分页和左右滑动都不受影响） */}
                <ScrollView
                  style={s.pageScroll}
                  contentContainerStyle={s.pageBody}
                  showsVerticalScrollIndicator={false}
                  bounces={false}
                >
                  {renderPage(item)}
                </ScrollView>
              </View>
            )}
          />
        </View>

        <View style={[s.footer, { paddingBottom: safeBottom() + 14 }]}>
          <View style={s.dots}>
            {INDEXES.map((index) => (
              <View key={index} style={[s.dot, index === page && s.dotOn]} />
            ))}
          </View>
          {page === 0 ? (
            <Pressable style={s.btn} onPress={() => go(1)}><Text style={s.btnText}>开始回顾</Text></Pressable>
          ) : page === PAGE_COUNT - 1 ? (
            <>
              {canShare ? (
                <Pressable style={[s.btn, saving && { opacity: 0.7 }]} onPress={() => void saveImage()}><Text style={s.btnText}>{saving ? '正在生成…' : '存为图片'}</Text></Pressable>
              ) : null}
              <View style={s.rowBtns}>
                <Pressable style={s.ghost} onPress={() => go(0)}><Text style={s.ghostText}>再翻一遍</Text></Pressable>
                <Pressable style={s.ghost} onPress={onClose}><Text style={s.ghostText}>回到课表</Text></Pressable>
              </View>
              {saveHint ? <Text style={s.saveHint}>{saveHint}</Text> : null}
            </>
          ) : (
            <Pressable style={s.next} onPress={() => go(page + 1)}><Text style={s.nextText}>轻点继续 →</Text></Pressable>
          )}
        </View>
      </View>
    </Modal>
  );
}

interface Slide {
  label: string;
  value: string | number;
  unit?: string;
  small?: boolean;
  say: string;
  extra: ReactNode;
}

function StatPage({ slide, big }: { slide: Slide; big: number }) {
  const s = useStyles();
  return (
    <View style={s.stat}>
      <Text style={s.label}>{slide.label}</Text>
      <Text style={[slide.small ? s.bigRoom : s.big, { fontSize: slide.small ? Math.min(52, big * 0.52) : big }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>
        {slide.value}
        {slide.unit ? <Text style={s.unit}> {slide.unit}</Text> : null}
      </Text>
      <Text style={s.say}>{slide.say}</Text>
      {slide.extra}
    </View>
  );
}

function Num({ value, label, size, cell, wide }: {
  value: string | number;
  label: string;
  size?: number;
  cell?: boolean;
  wide?: boolean;
}) {
  const s = useStyles();
  return (
    <View style={cell ? [s.cell, wide && s.cellWide] : undefined}>
      <Text style={[s.num, { fontSize: size ?? t.display }]} numberOfLines={typeof value === 'string' ? 2 : 1} adjustsFontSizeToFit minimumFontScale={0.7}>
        {value}
      </Text>
      <Text style={s.meta}>{label}</Text>
    </View>
  );
}

function Axis({ left, right }: { left: string; right: string }) {
  const s = useStyles();
  return (
    <View style={s.axis}>
      <Text style={[s.label, { flexShrink: 1, marginRight: 6 }]}>{left}</Text>
      <Text style={s.label}>{right}</Text>
    </View>
  );
}

function Bars({ counts, highlight, height, gap }: { counts: number[]; highlight: number; height: number; gap: number }) {
  const s = useStyles();
  const max = Math.max(1, ...counts);
  return (
    <View style={[s.bars, { height, gap }]}>
      {counts.map((count, index) => (
        <View
          key={index}
          // 0 节不画柱：给个 4px 的兜底高度会让空周看着像「有一点点课」
          style={[
            s.bar,
            { height: count === 0 ? 0 : Math.max(4, Math.round((count / max) * (height - 6))) },
            index === highlight && s.barOn,
          ]}
        />
      ))}
    </View>
  );
}

function Heatmap({ stats }: { stats: RecapStats }) {
  const s = useStyles();
  const { colors } = useTheme();
  const peak = Math.max(1, ...stats.heat.flat());
  return (
    <View style={{ gap: 3 }} accessibilityLabel={`学期热力图，共 ${stats.fullDays} 天满课`}>
      {Array.from('一二三四五六日').map((day, i) => (
        <View key={day} style={{ flexDirection: 'row', gap: 3, alignItems: 'center' }}>
          <Text style={s.heatDay}>{day}</Text>
          {stats.heat.map((week, w) => (
            <View key={w} style={[s.heatCell, week[i] > 0 && {
              backgroundColor: colors.primary, opacity: 0.26 + 0.74 * week[i] / peak,
            }]} />
          ))}
        </View>
      ))}
      <Axis left="第 1 周" right={`第 ${stats.heat.length} 周`} />
    </View>
  );
}

function ShareCard({ stats, semester, width, numSize, cardRef }: {
  stats: RecapStats;
  semester: Semester;
  width: number;
  numSize: number;
  cardRef: CardRef;
}) {
  const s = useStyles();
  const hasStreak = stats.longestStreak > 1;
  return (
    <View ref={cardRef} collapsable={false} style={s.card}>
      <View style={s.blobWarm} />
      <View style={s.blobCool} />
      <View style={s.axis}>
        <Text style={s.brand}>soyo</Text>
        <Text style={s.meta}>{`${semester.name} · 第 1–${semester.totalWeeks} 周`}</Text>
      </View>
      <Text style={[s.scTitle, { fontSize: Math.min(32, Math.round(width * 0.082)) }]}>这学期的你</Text>
      <View style={s.scGrid}>
        <Num value={stats.totalSessions} label="节课" size={numSize} cell />
        <Num value={stats.busiestWeekCount} label="最忙一周" size={numSize} cell />
        <Num value={stats.earlyCount} label="次早八" size={numSize} cell />
        <Num value={stats.topRoom || '—'} label="最常去的教室" size={Math.min(numSize, Math.max(14, Math.floor((width - 100) / Math.max(2, stats.topRoom.length * 2))))} cell />
        <Num
          value={hasStreak ? `${stats.longestStreak} 节连堂` : '没有连堂'}
          label="最长的一口气"
          size={numSize}
          cell
          wide
        />
      </View>
      <Heatmap stats={stats} />
      <Text style={s.scFoot}>soyo 课表 · {stats.bySubject.length} 门课 · {stats.fullDays} 天满课</Text>
    </View>
  );
}

const useStyles = themedStyles(({ colors }) => StyleSheet.create({
  subjectBar: { height: 5, backgroundColor: colors.primary, borderRadius: 4 },
  heatDay: { color: colors.inkSoft, fontSize: 10, lineHeight: 12, width: 13 },
  heatCell: { flex: 1, height: 10, borderRadius: 2, backgroundColor: colors.line },
  root: { flex: 1, backgroundColor: colors.bg },
  topbar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingBottom: 4 },
  iconBtn: { minWidth: 56, height: 44, alignItems: 'center', justifyContent: 'center' },
  back: { fontSize: 27, marginTop: -4, color: colors.ink },
  skip: { fontSize: t.meta, color: colors.ink },
  stage: { flex: 1 },
  page: { paddingHorizontal: PAD },
  pageScroll: { flex: 1 },
  pageBody: { flexGrow: 1, paddingVertical: 6 },
  footer: { paddingHorizontal: PAD, paddingTop: 8, gap: 10 },
  dots: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, height: 16 },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.lineStrong },
  dotOn: { width: 16, backgroundColor: colors.primary },

  center: { flexGrow: 1, justifyContent: 'center', gap: 12 },
  // 最后一页：卡片自己撑满（flexGrow），提示只占一行，下游的空白留在这儿而不是卡片下面
  share: { flexGrow: 1, justifyContent: 'center', gap: 10 },
  hero: { alignSelf: 'center', aspectRatio: 1.65, borderRadius: radius.card, overflow: 'hidden', borderWidth: 1, borderColor: colors.glassEdge, ...shadow.card },
  coverBody: { gap: 10 },
  coverTitle: { fontSize: 52, fontWeight: '700', color: colors.ink, letterSpacing: -1 },
  say: { fontSize: t.bodyLg, lineHeight: 24, color: colors.ink },
  statsRow: { flexDirection: 'row', gap: 26, marginTop: 2, paddingTop: 14, borderTopWidth: 1, borderTopColor: colors.line },
  num: { fontSize: 27, fontWeight: '700', color: colors.ink },
  meta: { marginTop: 2, fontSize: t.meta, color: colors.inkFaint },

  stat: { flexGrow: 1, justifyContent: 'center', gap: 10, paddingBottom: 6 },
  label: { fontSize: 12.5, color: colors.ink, letterSpacing: 0.4 },
  big: { fontWeight: '700', color: colors.ink, letterSpacing: -3 },
  bigRoom: { fontWeight: '700', color: colors.ink, letterSpacing: -1.5 },
  unit: { fontSize: 15, fontWeight: '600', color: colors.ink },
  bars: { flexDirection: 'row', alignItems: 'flex-end', marginTop: 4 },
  bar: { flex: 1, borderRadius: 3, backgroundColor: colors.lineStrong },
  barOn: { backgroundColor: colors.primary },
  axis: { flexDirection: 'row', justifyContent: 'space-between' },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, maxWidth: 282 },
  dotCell: { borderRadius: 99, backgroundColor: colors.line },
  dotCellOn: { backgroundColor: colors.primary },

  list: { gap: 7, marginTop: 2 },
  more: { paddingTop: 2, fontSize: t.meta, color: colors.ink, textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14, backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassEdge, ...shadow.soft },
  rowOn: { backgroundColor: colors.primarySoft },
  rowName: { fontSize: 15, fontWeight: '600', color: colors.ink },
  rowMeta: { fontSize: t.meta, color: colors.inkSoft },

  // 设计稿的暖→冷渐变没有渐变库，用两团很淡的色块从角上透出来顶替。
  // 卡片撑满可用高度、格子跟着长（见 scGrid / cell），下游不再留一大片背景
  card: { flexGrow: 1, borderRadius: radius.sheet, padding: 20, overflow: 'hidden', backgroundColor: colors.glassDeep, borderWidth: 1, borderColor: colors.glassEdge, ...shadow.float },
  blobWarm: { position: 'absolute', top: -80, left: -70, width: 220, height: 220, borderRadius: 110, backgroundColor: colors.primarySoft },
  blobCool: { position: 'absolute', right: -70, bottom: -110, width: 240, height: 240, borderRadius: 120, backgroundColor: colors.linkSoft },
  brand: { fontSize: t.meta, fontWeight: '700', color: colors.ink, letterSpacing: 2 },
  scTitle: { fontWeight: '700', color: colors.ink, letterSpacing: -1, marginTop: 12, marginBottom: 14 },
  scGrid: { flexDirection: 'row', flexWrap: 'wrap', alignContent: 'stretch', gap: 10, flexGrow: 1 },
  cell: { flexGrow: 1, flexBasis: '45%', justifyContent: 'center', paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, backgroundColor: colors.glass },
  cellWide: { flexBasis: '100%' },
  scFoot: { marginTop: 14, fontSize: t.micro, color: colors.inkFaint },

  rowBtns: { flexDirection: 'row', gap: 10 },
  btn: { height: 52, borderRadius: radius.pill, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', ...shadow.soft },
  btnText: { fontSize: t.bodyLg, fontWeight: '600', color: colors.onPrimary },
  ghost: { flex: 1, height: 46, borderRadius: radius.pill, backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassEdge, alignItems: 'center', justifyContent: 'center' },
  ghostText: { fontSize: t.bodyLg, color: colors.ink },
  next: { height: 44, alignItems: 'center', justifyContent: 'center' },
  nextText: { fontSize: t.meta, fontWeight: '600', color: colors.ink },
  hint: { fontSize: t.meta, color: colors.ink, textAlign: 'center' },
  saveHint: { fontSize: t.micro, color: colors.ink, textAlign: 'center' },
}));
