import { type ComponentRef, type ReactNode, type RefObject, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Image,
  Modal,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { Course, Semester, WEEKDAY_LABELS, Weekday } from '../types';
import { buildRecap, hasRecap, RecapStats } from '../recap';
import { dateOf, datesOfWeek, periodSlot } from '../schedule';
import { colors, radius, shadow, type as t } from '../theme';
import { safeBottom, safeTop } from '../safeArea';
import { MarkerHighlight } from '../components/MarkerHighlight';

/** 学期回顾：七页横向翻页，最后一页是分享卡。
 *  view-shot 用 require 兜底；expo-file-system 只动态 import（静态引会把网页版刷白，见 apkUpdate）。
 *  样式表叫 s：文件卡在 20KB，每个引用省五个字节。 */

const PAGE_COUNT = 7;
const INDEXES = [0, 1, 2, 3, 4, 5, 6];
const PAD = 24;
const BACKGROUND = require('../../assets/skins/skin-final.jpg');
const COVER = require('../../assets/recap/cover.jpg');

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
  visible: boolean;
  semester: Semester;
  courses: Course[];
  onClose: () => void;
}

export function RecapScreen({ visible, semester, courses, onClose }: Props) {
  const { width } = useWindowDimensions();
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
      const target = new File(Paths.cache, 'soyo-recap.png');
      if (target.exists) target.delete();
      await new File(captured).copy(target);
      // 安卓的 Share 只认 message、iOS 认 url，字段不同是原生实现分家
      await Share.share(
        Platform.OS === 'ios' ? { url: target.uri } : { message: `我的学期回顾 · ${target.uri}` }
      );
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

  /** 第 2–6 页共用一张版式：小标题 + 大数字 + 一句话 + 这块图 */
  const slides: Slide[] = [
    {
      label: '这学期一共',
      value: stats.totalSessions,
      unit: '节',
      say: `平均每周 ${stats.avgPerWeek} 节，最轻的一周是第 ${stats.lightestWeek} 周，${stats.lightestWeekCount} 节。`,
      extra: (
        <>
          <Bars counts={stats.weekCounts} highlight={stats.busiestWeek - 1} height={70} gap={4} />
          <Axis left="第 1 周" right={`第 ${stats.weekCounts.length} 周`} />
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
      label: '八点前的课',
      value: stats.earlyCount,
      unit: '次',
      say:
        stats.earlyCount > 0
          ? `从第 1 节开始的课都算早八。${weekdayName(earlyPeak)}最多，${stats.earlyWeekdays[earlyPeak]} 次。`
          : '这学期的课都在八点以后，可以睡到自然醒。',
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
          <Text style={s.label}>一点一周，深色 = 有早八</Text>
        </>
      ),
    },
    {
      label: '去得最多的教室',
      value: stats.topRoom || '还没记地点',
      small: true,
      say: stats.topRoom
        ? `这学期有 ${stats.topRoomCount} 节课在这里。${
            stats.rooms[1] ? `第二多的是 ${stats.rooms[1].name}，${stats.rooms[1].count} 节。` : ''
          }`
        : '课表里没填教室，补上地点再来看。',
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
      value: stats.longestStreak,
      unit: '节连堂',
      say:
        stats.longestStreak > 1
          ? `${md(streakDay)}${weekdayName((stats.streakWeekday ?? 1) - 1)}，${streakStart?.start ?? ''} 到 ${streakEnd?.end ?? ''}，${
              streakSubjects.size > 1 ? `这口气里有 ${streakSubjects.size} 门课。` : '同一门课连上。'
            }`
          : '这学期没有连堂，最长就是单独一节。',
      extra: (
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
        </View>
      ),
    },
  ];

  const renderPage = (index: number) => {
    if (index === 0) {
      const heroH = Math.min(300, Math.max(190, Math.round(stageH * 0.42)));
      return (
        <View style={s.center}>
          <View style={[s.hero, { height: heroH }]}>
            <Image source={COVER} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
          </View>
          <View style={s.coverBody}>
            <Text style={s.label}>{`${semester.name} · 第 1–${semester.totalWeeks} 周`}</Text>
            <Text style={[s.coverTitle, { fontSize: Math.min(52, Math.round(width * 0.133)) }]}>这学期的你</Text>
            <MarkerHighlight
              rows={[
                { before: '这学期你上了 ', word: `${stats.totalSessions} 节课` },
                {
                  before: '里头有 ',
                  word: `${stats.earlyCount} 次早八`,
                  after: `，最忙一周 ${stats.busiestWeekCount} 节`,
                  mark: 'wave',
                },
              ]}
              caption="点一下重画 · 翻完约 30 秒，最后一张能发朋友圈"
            />
          </View>
        </View>
      );
    }

    if (index < PAGE_COUNT - 1) return <StatPage slide={slides[index - 1]} big={big} />;

    return (
      <View style={s.center}>
        <ShareCard stats={stats} semester={semester} width={width - PAD * 2} cardRef={cardRef} />
        <Text style={s.hint}>
          {canShare ? '点「存为图片」发到微信，也可以截屏' : '长按卡片保存，或截图发出去'}
        </Text>
      </View>
    );
  };

  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={s.root}>
        <Image source={BACKGROUND} style={s.bg} resizeMode="cover" />

        <View style={[s.topbar, { paddingTop: safeTop() }]}>
          <Pressable focusable={false} onPress={() => (page === 0 ? onClose() : go(page - 1))} hitSlop={10} style={s.iconBtn}><Text style={s.back}>‹</Text></Pressable>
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
              <View style={[s.page, { width, height: stageH || undefined }]}>{renderPage(item)}</View>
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

function Num({ value, label, small, cell, wide }: {
  value: string | number;
  label: string;
  small?: boolean;
  cell?: boolean;
  wide?: boolean;
}) {
  return (
    <View style={cell ? [s.cell, wide && s.cellWide] : undefined}>
      <Text style={[s.num, small && { fontSize: 27 }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
        {value}
      </Text>
      <Text style={s.meta}>{label}</Text>
    </View>
  );
}

function Axis({ left, right }: { left: string; right: string }) {
  return (
    <View style={s.axis}>
      <Text style={s.label}>{left}</Text>
      <Text style={s.label}>{right}</Text>
    </View>
  );
}

function Bars({ counts, highlight, height, gap }: { counts: number[]; highlight: number; height: number; gap: number }) {
  const max = Math.max(1, ...counts);
  return (
    <View style={[s.bars, { height, gap }]}>
      {counts.map((count, index) => (
        <View key={index} style={[s.bar, { height: Math.max(4, Math.round((count / max) * (height - 6))) }, index === highlight && s.barOn]} />
      ))}
    </View>
  );
}

function ShareCard({ stats, semester, width, cardRef }: {
  stats: RecapStats;
  semester: Semester;
  width: number;
  cardRef: CardRef;
}) {
  return (
    <View ref={cardRef} collapsable={false} style={s.card}>
      <View style={s.blobWarm} />
      <View style={s.blobCool} />
      <View style={s.axis}>
        <Text style={s.brand}>soyo</Text>
        <Text style={s.meta}>{`${semester.name} · 第 1–${semester.totalWeeks} 周`}</Text>
      </View>
      <Text style={[s.scTitle, { fontSize: Math.min(27, Math.round(width * 0.069)) }]}>这学期的你</Text>
      <View style={s.scGrid}>
        <Num value={stats.totalSessions} label="节课" small cell />
        <Num value={stats.busiestWeekCount} label="最忙一周" small cell />
        <Num value={stats.earlyCount} label="次早八" small cell />
        <Num value={stats.topRoom || '—'} label="最常去的教室" small cell />
        <Num value={`${stats.longestStreak} 节连堂`} label="最长的一口气" small cell wide />
      </View>
      <Text style={s.scFoot}>soyo 课表 · 期末回顾</Text>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  bg: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, width: '100%', height: '100%' },
  topbar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingBottom: 4 },
  iconBtn: { minWidth: 56, height: 44, alignItems: 'center', justifyContent: 'center' },
  back: { fontSize: 27, marginTop: -4, color: colors.ink },
  skip: { fontSize: t.meta, color: colors.primaryInk },
  stage: { flex: 1 },
  page: { paddingHorizontal: PAD },
  footer: { paddingHorizontal: PAD, paddingTop: 8, gap: 10 },
  dots: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, height: 16 },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.lineStrong },
  dotOn: { width: 16, backgroundColor: colors.primary },

  center: { flex: 1, justifyContent: 'center', gap: 12 },
  // 照片是浮在浅玻璃底上的一张卡：白描边 + 大而淡的影，和 App 里其它浮起的东西同一套
  hero: { borderRadius: radius.card, overflow: 'hidden', borderWidth: 1, borderColor: colors.glassEdge, ...shadow.card },
  coverBody: { gap: 10 },
  coverTitle: { fontSize: 52, fontWeight: '700', color: colors.ink, letterSpacing: -1 },
  say: { fontSize: t.bodyLg, lineHeight: 24, color: colors.inkSoft },
  statsRow: { flexDirection: 'row', gap: 26, marginTop: 2, paddingTop: 14, borderTopWidth: 1, borderTopColor: colors.line },
  num: { fontSize: 27, fontWeight: '700', color: colors.ink },
  meta: { marginTop: 2, fontSize: t.meta, color: colors.inkFaint },

  stat: { flex: 1, justifyContent: 'center', gap: 10, paddingBottom: 6 },
  label: { fontSize: 12.5, color: colors.inkFaint, letterSpacing: 0.4 },
  big: { fontWeight: '700', color: colors.ink, letterSpacing: -3 },
  bigRoom: { fontWeight: '700', color: colors.ink, letterSpacing: -1.5 },
  unit: { fontSize: 15, fontWeight: '600', color: colors.inkSoft },
  bars: { flexDirection: 'row', alignItems: 'flex-end', marginTop: 4 },
  bar: { flex: 1, borderRadius: 3, backgroundColor: colors.lineStrong },
  barOn: { backgroundColor: colors.primary },
  axis: { flexDirection: 'row', justifyContent: 'space-between' },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, maxWidth: 282 },
  dotCell: { borderRadius: 99, backgroundColor: colors.line },
  dotCellOn: { backgroundColor: colors.primary },

  list: { gap: 7, marginTop: 2 },
  row: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14, backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassEdge, ...shadow.soft },
  rowOn: { backgroundColor: colors.primarySoft },
  rowName: { fontSize: 15, fontWeight: '600', color: colors.ink },
  rowMeta: { fontSize: t.meta, color: colors.inkSoft },

  // 设计稿的暖→冷渐变没有渐变库，用两团很淡的色块从角上透出来顶替
  card: { borderRadius: radius.sheet, padding: 20, overflow: 'hidden', backgroundColor: colors.glassDeep, borderWidth: 1, borderColor: colors.glassEdge, ...shadow.float },
  blobWarm: { position: 'absolute', top: -80, left: -70, width: 220, height: 220, borderRadius: 110, backgroundColor: colors.primarySoft },
  blobCool: { position: 'absolute', right: -70, bottom: -110, width: 240, height: 240, borderRadius: 120, backgroundColor: colors.linkSoft },
  brand: { fontSize: t.meta, fontWeight: '700', color: colors.ink, letterSpacing: 2 },
  scTitle: { fontWeight: '700', color: colors.ink, letterSpacing: -1, marginTop: 12, marginBottom: 14 },
  scGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  cell: { flexGrow: 1, flexBasis: '45%', paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, backgroundColor: colors.glass },
  cellWide: { flexBasis: '100%' },
  scFoot: { marginTop: 14, fontSize: t.micro, color: colors.inkFaint },

  rowBtns: { flexDirection: 'row', gap: 10 },
  btn: { height: 52, borderRadius: radius.pill, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', ...shadow.soft },
  btnText: { fontSize: t.bodyLg, fontWeight: '600', color: colors.onPrimary },
  ghost: { flex: 1, height: 46, borderRadius: radius.pill, backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassEdge, alignItems: 'center', justifyContent: 'center' },
  ghostText: { fontSize: t.bodyLg, color: colors.ink },
  next: { height: 44, alignItems: 'center', justifyContent: 'center' },
  nextText: { fontSize: t.meta, color: colors.inkSoft },
  hint: { fontSize: t.meta, color: colors.inkFaint, textAlign: 'center' },
  saveHint: { fontSize: t.micro, color: colors.primaryInk, textAlign: 'center' },
});
