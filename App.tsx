import { StatusBar } from 'expo-status-bar';
import { memo, ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AppData, Course, WEEKDAY_LABELS, Weekday } from './src/types';
import { addDays, atTime, dateOf, parseISODate, toISODate, weekOfDate } from './src/schedule';
import { makeInitialSemester } from './src/seed';
import { demoData, demoFlag, demoRequested } from './src/demo';
import { editCourse, switchTerm, weekFor } from './src/library';
import { Recovery } from './src/components/Recovery';
import { ExamPanel } from './src/components/ExamPanel';
import { sortedExams } from './src/day';
import { LibraryPanel } from './src/components/LibraryPanel';
import { useClock } from './src/hooks/useClock';
import { useWeather } from './src/hooks/useWeather';
import { loadData } from './src/storage';
import { DEFAULT_PREFS, ReminderPrefs, loadPrefs, savePrefs } from './src/reminderPrefs';
import { clampLead } from './src/reminders';
import {
  openAppSettings,
  openAutoStartSettings,
  openBatteryOptimizationSettings,
} from './src/permissions';
import { describeDate } from './src/todos';
import { radius, type as t, themedStyles, useTheme } from './src/theme';
import { AddCourseSheet } from './src/components/AddCourseSheet';
import { AddTodoSheet } from './src/components/AddTodoSheet';
import { CourseDetailSheet } from './src/components/CourseDetailSheet';
import { PermissionSheet } from './src/components/PermissionSheet';
import { PinHintModal } from './src/components/PinHintModal';
import { SlotActionSheet } from './src/components/SlotActionSheet';
import WebImportSheet from './src/components/WebImportSheet';
import { TabBar, Tab } from './src/components/TabBar';
import { WeekScreen } from './src/screens/WeekScreen';
import { TodosScreen } from './src/screens/TodosScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { RecapScreen } from './src/screens/RecapScreen';
import { buildRecap, hasRecap } from './src/recap';
import { pinTodayWidget, refreshTodayWidget } from './src/widget/refresh';
import { safeBottom } from './src/safeArea';
import { skinFor } from './src/skin';
import { campusFor } from './src/campus';
import { requestWeatherLocation } from './src/location';
import { SponsorSheet } from './src/components/SponsorSheet';
import { openUpdate } from './src/updater';
import { useReminderScheduling } from './src/hooks/useReminderScheduling';
import { useTodoActions } from './src/hooks/useTodoActions';
import { useUpdateCheck } from './src/hooks/useUpdateCheck';
import { usePersistData } from './src/hooks/usePersistData';
import { useAndroidBack } from './src/hooks/useAndroidBack';
import { SaveFailedBanner } from './src/components/SaveFailedBanner';

/**
 * 周次永远落在 1..总周数 之间。
 * 开学前打开会算出第 0 周甚至负数，把总周数改小之后当前周也可能越界；
 * 越界的周次会让标题写着「第 N 周」、课表画的却是别的周。
 */
function clampWeek(week: number, totalWeeks: number): number {
  return Math.min(Math.max(1, totalWeeks), Math.max(1, week));
}

/** 底部一次性提示：一句话 + 可选的一个动作（目前只有「撤销」） */
type Notice = { text: string; actionLabel?: string; onAction?: () => void };

/** 提示条停多久：够看清、够点回来，又不至于一直挡在标签栏上方 */
const NOTICE_MS = 6000;

/**
 * 「期末自动弹回顾」做过没有。
 *
 * 存法照 storage.ts / reminderPrefs.ts 的约定（独立 key + 自己吞异常）：
 * 这个标记丢了最多下次期末再弹一次，跟课表本身的重要性不是一回事，
 * 所以没往 storage.ts 里塞。
 */
const RECAP_AUTO_KEY = 'soyo.recap.auto.v2.';

async function loadRecapAutoShown(start: string): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(RECAP_AUTO_KEY + start)) === '1';
  } catch {
    return false;
  }
}

async function markRecapAutoShown(start: string): Promise<void> {
  try {
    await AsyncStorage.setItem(RECAP_AUTO_KEY + start, '1');
  } catch {
    // 存不下就算了：最坏只是下次期末再弹一次，不该因为这个挡住回顾页
  }
}

// 首次进入挂载，之后保留滚动位置。隐藏时跳过时钟等来自父组件的更新。
const Page = memo(function Page({ active, children }: { active: boolean; children: ReactNode }) {
  const styles = useStyles();
  const [visited, setVisited] = useState(active);
  useEffect(() => {
    if (active) setVisited(true);
  }, [active]);
  if (!visited && !active) return null;
  return (
    <View style={[styles.page, !active && styles.pageHidden]}
      pointerEvents={active ? 'auto' : 'none'}
      accessibilityElementsHidden={!active}
      importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}>
      {children}
    </View>
  );
}, (prev, next) => !prev.active && !next.active);

export default function App() {
  const styles = useStyles();
  const { dark } = useTheme();
  const bottomPad = safeBottom();
  const [data, setData] = useState<AppData | null>(null);
  /** 落盘：只有 commit 点过的改动才写；写失败会把提示翻到界面上，留一次重试 */
  const { markDirty, saveFailed, retry: retrySave } = usePersistData(data);
  // 设计验收用：`&settings=1` / `&todos=1` 直接开对应页签，省得每次手点（发布版恒为 week）
  const [tab, setTab] = useState<Tab>(() => {
    if (!demoRequested()) return 'week';
    if (demoFlag('settings')) return 'settings';
    if (demoFlag('todos')) return 'todos';
    return 'week';
  });
  const [week, setWeek] = useState(1);
  const [sheetVisible, setSheetVisible] = useState(false);
  const [editing, setEditing] = useState<Course | null>(null);
  const [examsVisible, setExamsVisible] = useState(false);
  const [libraryVisible, setLibraryVisible] = useState(false);
  const [webImportVisible, setWebImportVisible] = useState(false);
  const [detail, setDetail] = useState<Course | null>(null);
  const [prefs, setPrefs] = useState<ReminderPrefs>(DEFAULT_PREFS);
  /** launcher 不支持「一键添加」时，改用一页手把手说明 */
  const [pinHintVisible, setPinHintVisible] = useState(false);
  /** 「放到桌面」的请求有没有被 launcher 接走 —— true 也只代表请求发出去了，不代表真加上了 */
  const [pinAccepted, setPinAccepted] = useState(false);
  /** 点空白格后先问「加课还是加待办」 */
  const [slot, setSlot] = useState<{ weekday: Weekday; period: number; date: string } | null>(
    null
  );
  /** 从空白格进建课表单时预填的星期 / 节次 */
  const [addPrefill, setAddPrefill] = useState<{
    weekday: Weekday;
    periodStart: number;
    periodEnd: number;
  } | null>(null);
  const clock = useClock();
  const today = toISODate(clock);
  const [loadFailed, setLoadFailed] = useState<'data' | 'prefs' | null>(null);
  const [attempt, setAttempt] = useState(0);
  const weatherLine = useWeather(clock, !!data?.courses.length, !!prefs.localWeather);
  /**
   * 底部一次性提示：空课表点回顾、网页端开提醒、清空 / 导入后的撤销都走它。
   * 一套东西、一个位置，比每处各造一条 toast 好认，也不会跟 SaveFailedBanner 抢地方。
   */
  const [notice, setNotice] = useState<Notice | null>(null);
  /** 提示条的自动收起定时器：换新提示前要清掉旧的，否则新的会被旧的提前收走 */
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** 期末自动弹回顾只判一次；课表还空着时先不判，等导入后再看 */
  const [recapAutoChecked, setRecapAutoChecked] = useState<string>();
  /** 学期回顾：设置页里常驻的入口，期末那几周也会自动浮出来一次 */
  const [recapVisible, setRecapVisible] = useState(() => demoRequested() && demoFlag('recap'));
  const [sponsorVisible, setSponsorVisible] = useState(() => demoRequested() && demoFlag('sponsor'));
  /**
   * 只在用户真的改动了课表时落盘。
   * 早先是在 data 一变就自动保存，结果**首次打开就会把示例数据写死进本地**，
   * 之后改示例作息表、改学期起始日，App 里永远是旧的那份——调试时会被坑。
   */
  const commit = useCallback((updater: (prev: AppData) => AppData) => {
    // 落盘不放在 updater 里：updater 会被 React 重复调用（StrictMode 下尤其），
    // 副作用混在里面既可能写两次，写失败也没人知道。这里只打标记，写到 effect 里。
    markDirty();
    setData((prev) => (prev ? updater(prev) : prev));
  }, [markDirty]);

  /** 存档里保留上一版，提示条提供一次快速撤销。 */
  const showNotice = useCallback((next: Notice) => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    setNotice(next);
    noticeTimer.current = setTimeout(() => setNotice(null), NOTICE_MS);
  }, []);

  /** 主动关掉提示（点了撤销就别再让它挂在那儿倒计时） */
  const dismissNotice = useCallback(() => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = null;
    setNotice(null);
  }, []);

  // 卸载时把定时器带走：否则 6 秒后的 setNotice 打在已经没了的树上
  useEffect(
    () => () => {
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
    },
    []
  );

  const {
    permission,
    permissions,
    permissionSheetVisible,
    setPermissionSheetVisible,
    scheduledCount,
    scheduleError,
    retrySchedule,
    testState,
    nextReminderLabel,
    invalidateSchedule,
    handleRequestNotifications,
    handleRequestExactAlarm,
    handleTestReminder,
  } = useReminderScheduling(data, prefs, weatherLine, today);

  const {
    todoSheetVisible,
    editingTodo,
    todoDate,
    openNewTodo,
    openTodo,
    closeTodoSheet,
    saveTodo,
    toggleTodo,
    deleteTodo,
  } = useTodoActions(commit);

  const { updateInfo, updateStatus, checkUpdate, updateChecked, installView, install, cancelInstall } =
    useUpdateCheck();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [saved, preferences] = await Promise.allSettled([loadData(), loadPrefs()]);
      if (cancelled) return;
      if (preferences.status === 'rejected') { setLoadFailed('prefs'); return; }
      if (saved.status === 'rejected') { setLoadFailed('data'); return; }
      const next = saved.value ?? (demoRequested() ? demoData() : { semester: makeInitialSemester(), courses: [] });
      setPrefs(preferences.value);
      setWeek(weekFor(next.semester, new Date()));
      setData(next);
    })().catch(() => {
      if (!cancelled) setLoadFailed('data');
    });
    return () => { cancelled = true; };
  }, [attempt]);

  const currentWeek = data ? weekFor(data.semester, clock) : 1;
  const formerWeek = useRef(currentWeek);
  useEffect(() => {
    const before = formerWeek.current;
    formerWeek.current = currentWeek;
    setWeek((w) => w === before ? currentWeek : w);
  }, [currentWeek]);

  /** 总周数被改小之后，当前周可能已经越界，收回到有效范围里 */
  useEffect(() => {
    if (!data) return;
    setWeek((w) => clampWeek(w, data.semester.totalWeeks));
  }, [data]);

  /**
   * 期末那几周自动把回顾浮出来一次。
   *
   * 上面「期末那几周也会自动浮出来一次」的注释以前只是承诺、代码里没有实现，
   * 于是不主动点设置页的人永远看不到学期总结。这里补上：学期最后两周内、
   * 且本地没标记过，就弹一次，标记落盘后不再打扰。
   * 课表还空着时不写标记 —— 等用户导入课表后再判一次，别把唯一一次机会烧在空课表上。
   */
  useEffect(() => {
    if (!data || recapAutoChecked === data.semester.startDate) return;
    const start = data.semester.startDate;
    const totalWeeks = data.semester.totalWeeks;
    const nowWeek = weekOfDate(parseISODate(today), data.semester);
    if (nowWeek < 1 || nowWeek > totalWeeks) return;
    if (nowWeek <= totalWeeks - 2) return;

    let cancelled = false;
    void (async () => {
      if (await loadRecapAutoShown(start)) {
        if (!cancelled) setRecapAutoChecked(start);
        return;
      }
      if (!hasRecap(buildRecap(data.semester, data.courses))) return;
      await markRecapAutoShown(start);
      if (cancelled) return;
      setRecapAutoChecked(start);
      setRecapVisible(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [data, recapAutoChecked, today]);

  /**
   * 安卓返回键：不在课表页时先回课表，再按一次才退出。
   * 以前没有任何监听，在设置页按返回会直接退 App，用户会以为自己点错了。
   * 各个弹层自己处理返回（Modal 的 onRequestClose），这里只管页签。
   */
  useAndroidBack(() => {
    if (tab === 'week') return false;
    setTab('week');
    return true;
  });

  /** 课表一变就顺手把桌面小组件刷一遍（桌面上没放组件时什么都不会发生） */
  useEffect(() => {
    if (!data) return;
    void refreshTodayWidget(data);
  }, [data]);

  const updatePrefs = (patch: Partial<ReminderPrefs>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    void savePrefs(next).catch(() => showNotice({ text: '偏好未保存，请检查存储空间后重试' }));
  };

  const toggleLocation = async () => {
    if (prefs.localWeather) {
      updatePrefs({ localWeather: false });
    } else if (await requestWeatherLocation()) {
      updatePrefs({ localWeather: true });
    } else {
      showNotice({ text: '未获得定位权限，仍使用郑大校园天气' });
    }
  };

  const handleToggleReminders = (enabled: boolean) => {
    updatePrefs({ enabled });
    // 网页预览没有通知通道（permission 会停在 'unsupported'）：开关照样存，
    // 但得在按下的这一刻说清「这里不会真的响」。否则旁边那个能调的旋钮
    // 和一句「已开启」就是在骗人 —— 网页端做到的只有排期预览，通知发不出去。
    if (enabled && permission === 'unsupported') {
      showNotice({ text: '网页预览收不到系统通知；装到手机上这个开关才会真的提醒你' });
    }
  };

  const handleLeadChange = (minutes: number) => {
    updatePrefs({ leadMinutes: clampLead(minutes) });
    invalidateSchedule();
  };

  /**
   * 「放到桌面」：`requestPinAppWidget` 返回 true 只代表「请求交给系统了」，
   * 不代表桌面上真弹了确认框 —— 不少国产 launcher 收下请求后什么也不做。
   * 所以无论结果如何都给一页手动添加的说明，别让按钮点了像没反应。
   */
  const handlePinWidget = async () => {
    const accepted = await pinTodayWidget();
    setPinAccepted(accepted);
    setPinHintVisible(true);
  };

  const openBlankSlot = useCallback((weekday: Weekday, period: number) => {
    if (data) setSlot({ weekday, period, date: toISODate(dateOf(week, weekday, data.semester)) });
  }, [data, week]);

  const openEditCourse = useCallback((course: Course) => {
    setDetail(null);
    setEditing(data?.courses.find((c) => c.id === course.id) ?? course);
    setSheetVisible(true);
  }, [data?.courses]);

  if (!data) {
    return (
      <View style={styles.root}>
        <StatusBar style={dark ? "light" : "dark"} />
        <View style={styles.boot}>
          <Text style={styles.bootText}>soyo</Text>
          {loadFailed && <Recovery prefsFailed={loadFailed === 'prefs'}
            retry={() => { setLoadFailed(null); setAttempt((n) => n + 1); }} />}
        </View>
      </View>
    );
  }

  const { semester, courses } = data;
  const nextExam = prefs.examMode
    ? sortedExams(data.exams ?? []).find((x) => atTime(parseISODate(x.date), x.time) >= clock)
    : undefined;
  const totalWeeks = semester.totalWeeks;
  const { scene, phase } = skinFor(clock, semester);
  const campus = campusFor(scene, dark);

  /**
   * 空课表不弹回顾：一屏接一屏的空白没人想翻。
   * 但入口不能点了没反应 —— 设置页那行照样可点，那就当场说清为什么没开，
   * 同时把 `recapDisabled` 传给设置页，让它在空课表时把这一行置灰。
   */
  const openRecap = () => {
    if (!hasRecap(buildRecap(semester, courses))) {
      showNotice({ text: '课表还是空的，导入或添加课程后才有学期回顾' });
      return;
    }
    setRecapVisible(true);
  };

  const openAddCourse = () => {
    setEditing(null);
    setAddPrefill(null);
    setSheetVisible(true);
  };

  const handleAddCourseFromSlot = () => {
    if (!slot) return;
    setAddPrefill({
      weekday: slot.weekday,
      periodStart: slot.period,
      periodEnd: Math.min(slot.period + 1, semester.periods.length),
    });
    setEditing(null);
    setSheetVisible(true);
    setSlot(null);
  };

  const handleAddTodoFromSlot = () => {
    openNewTodo(slot ? slot.date : undefined);
    setSlot(null);
  };

  /** 新增和编辑共用一个表单：id 已存在就替换 */
  const handleSaveCourse = (course: Course) => {
    commit((prev) => {
      const exists = prev.courses.some((c) => c.id === course.id);
      return {
        ...prev,
        courses: exists
          ? prev.courses.map((c) => (c.id === course.id ? editCourse(c, course) : c))
          : [...prev.courses, course],
      };
    });
    setSheetVisible(false);
    setEditing(null);
  };

  const handleDelete = (course: Course) => {
    commit((prev) => ({
      ...prev,
      courses: prev.courses.filter((c) => c.id !== course.id),
    }));
    setDetail(null);
  };

  /**
   * 撤销：把快照原样写回，并让当前周别越界。
   * 只回滚学期与课程 —— 清空课表和网页导入都不碰待办，
   * 把待办也塞进快照，反而会冲掉「清空之后刚加的那条」。
   */
  const restoreCourses = (snapshot: Pick<AppData, 'semester' | 'courses'>) => {
    commit((prev) => ({ ...prev, semester: snapshot.semester, courses: snapshot.courses }));
    invalidateSchedule();
    setWeek((w) => clampWeek(w, snapshot.semester.totalWeeks));
  };

  /**
   * 清空全部课程是落盘即生效的破坏性操作（设置页那个「再点一次」只防手滑），
   * 所以必须留一条能点回来的路：快照 + 6 秒撤销。
   */
  const handleClearCourses = () => {
    if (!courses.length) {
      // 本来就是空的：别弹一条「已清空 0 门」的假撤销
      showNotice({ text: '课表现在就是空的' });
      return;
    }
    const snapshot = { semester, courses };
    commit((prev) => switchTerm(prev, { semester, courses: [], exams: prev.exams }));
    invalidateSchedule();
    showNotice({
      text: `已清空 ${courses.length} 门课程`,
      actionLabel: '撤销',
      onAction: () => restoreCourses(snapshot),
    });
  };

  const applyLibrary = (next: AppData) => {
    dismissNotice();
    commit(() => next);
    setLibraryVisible(false);
    setWeek(weekFor(next.semester, clock));
    invalidateSchedule();
    setTab('week');
    showNotice({ text: `已载入 ${next.courses.length} 门课程，可在设置里查看备份` });
  };

  /**
   * 清理已完成的待办。
   *
   * 待办页那边要点两次才触发（它自己防手滑），但删掉同样找不回来，
   * 所以照样挂到同一条 6 秒撤销上 —— 删和撤销走同一条路，用户不用记两套。
   */
  const handleClearDone = () => {
    const cleared = (data.todos ?? []).filter((todo) => todo.done);
    if (!cleared.length) return;
    commit((prev) => ({ ...prev, todos: (prev.todos ?? []).filter((todo) => !todo.done) }));
    showNotice({
      text: `已清理 ${cleared.length} 条已完成的待办`,
      actionLabel: '撤销',
      onAction: () => {
        commit((prev) => {
          // 只补回被清掉的那几条：期间新加 / 新改的待办按 id 去重后原样留着
          const kept = (prev.todos ?? []).filter(
            (todo) => !cleared.some((gone) => gone.id === todo.id)
          );
          return { ...prev, todos: [...kept, ...cleared] };
        });
      },
    });
  };

  const handleShiftStart = (days: number) => {
    const startDate = toISODate(addDays(parseISODate(semester.startDate), days));
    if (data.history?.some((term) => term.semester.startDate === startDate)) {
      showNotice({ text: '这个开学日已有课表，请从学期历史切换' });
      return;
    }
    commit((prev) => ({
      ...prev,
      semester: {
        ...prev.semester,
        startDate,
      },
    }));
    invalidateSchedule();
  };

  const handleChangeWeeks = (delta: number) => {
    commit((prev) => ({
      ...prev,
      semester: {
        ...prev.semester,
        totalWeeks: Math.min(30, Math.max(1, prev.semester.totalWeeks + delta)),
      },
    }));
    invalidateSchedule();
  };

  return (
    <View style={[styles.root, { backgroundColor: campus.paper }]}>
      <StatusBar style={dark ? "light" : "dark"} />

      <View style={styles.content}>
        <Page active={tab === 'week'}>
          <WeekScreen
            campus={campus}
            phase={phase}
            semester={semester}
            courses={courses}
            week={week}
            currentWeek={currentWeek}
            now={clock}
            weather={weatherLine}
            exam={nextExam}
            onExams={() => setExamsVisible(true)}
            todos={data.todos ?? []}
            onWeekChange={(w) => setWeek(Math.min(Math.max(1, w), totalWeeks))}
            onPressCourse={setDetail}
            onPressBlank={openBlankSlot}
            onLongPressCourse={openEditCourse}
            onOpenImport={() => setWebImportVisible(true)}
            onAddCourse={openAddCourse}
          />
        </Page>

        <Page active={tab === 'todos'}>
          <TodosScreen
            campus={campus}
            todos={data.todos ?? []}
            today={today}
            onCreate={() => openNewTodo()}
            onOpenTodo={openTodo}
            onToggleTodo={toggleTodo}
            // 「清理已完成」也走同一条撤销，见 handleClearDone
            onClearDone={handleClearDone}
          />
        </Page>

        <Page active={tab === 'settings'}>
          <SettingsScreen
            campus={campus}
            semester={semester}
            courseCount={courses.length}
            active={tab === 'settings'}
            importOpen={webImportVisible}
            prefs={prefs}
            permission={permission}
            permissions={permissions}
            scheduledCount={scheduledCount}
            scheduleError={scheduleError}
            retrySchedule={retrySchedule}
            onEvening={() => updatePrefs({ evening: !prefs.evening })}
            onLocation={() => void toggleLocation()}
            nextReminderLabel={nextReminderLabel}
            testState={testState}
            onToggleReminders={handleToggleReminders}
            onLeadChange={handleLeadChange}
            onTestReminder={() => {
              void handleTestReminder();
            }}
            onOpenPermissionGuide={() => setPermissionSheetVisible(true)}
            onOpenImport={() => setWebImportVisible(true)}
            onExams={() => setExamsVisible(true)}
            onLibrary={() => setLibraryVisible(true)}
            onOpenRecap={openRecap}
            // 空课表时设置页把「学期回顾」置灰；点进来也只会得到一条说明，见 openRecap
            recapDisabled={courses.length === 0}
            onOpenSponsor={() => setSponsorVisible(true)}
            onPinWidget={() => {
              void handlePinWidget();
            }}
            onShiftStart={handleShiftStart}
            onChangeWeeks={handleChangeWeeks}
            onClearCourses={handleClearCourses}
            updateInfo={updateInfo}
            updateStatus={updateStatus}
            updateChecked={updateChecked}
            onCheckUpdate={() => {
              void checkUpdate(true);
            }}
            onOpenUpdate={() => {
              if (updateInfo) void openUpdate(updateInfo);
            }}
            installView={installView}
            onInstall={() => {
              void install();
            }}
            onCancelInstall={cancelInstall}
          />
        </Page>
      </View>

      {saveFailed ? <SaveFailedBanner onRetry={retrySave} /> : null}

      {/* 一次性提示条：撤销清空 / 撤销导入、空课表点回顾、网页端打开提醒的说明都落在这里 */}
      {notice ? (
        <View style={styles.notice}>
          <Text style={styles.noticeText}>{notice.text}</Text>
          {notice.actionLabel && notice.onAction ? (
            <Pressable
              onPress={() => {
                const run = notice.onAction;
                dismissNotice();
                run?.();
              }}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={notice.actionLabel}
              style={({ pressed }) => [styles.noticeActionHit, pressed && styles.pressed]}
            >
              <Text style={styles.noticeAction}>{notice.actionLabel}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <View style={[styles.tabHolder, { paddingBottom: bottomPad + 10 }]}>
        <TabBar value={tab} onChange={setTab} />
      </View>

      {sheetVisible && <AddCourseSheet
        visible
        semester={semester}
        courses={courses}
        initial={editing}
        prefill={addPrefill}
        onClose={() => {
          setSheetVisible(false);
          setEditing(null);
          setAddPrefill(null);
        }}
        onSave={handleSaveCourse}
      />}

      <SlotActionSheet
        visible={slot !== null}
        slotLabel={slot ? `周${WEEKDAY_LABELS[slot.weekday]} 第 ${slot.period} 节` : ''}
        dateLabel={slot ? describeDate(slot.date, toISODate(new Date())) : ''}
        onAddCourse={handleAddCourseFromSlot}
        onAddTodo={handleAddTodoFromSlot}
        onClose={() => setSlot(null)}
      />

      {todoSheetVisible && <AddTodoSheet
        visible
        date={todoDate}
        today={today}
        initial={editingTodo}
        onClose={closeTodoSheet}
        onSave={saveTodo}
        onDelete={editingTodo ? () => deleteTodo(editingTodo.id) : undefined}
      />}

      <PermissionSheet
        visible={permissionSheetVisible}
        snapshot={permissions}
        onRequestNotifications={() => {
          void handleRequestNotifications();
        }}
        onRequestExactAlarm={() => {
          void handleRequestExactAlarm();
        }}
        onOpenBattery={() => {
          void openBatteryOptimizationSettings();
        }}
        onOpenAutoStart={() => {
          void openAutoStartSettings();
        }}
        onOpenAppSettings={() => {
          void openAppSettings();
        }}
        onClose={() => setPermissionSheetVisible(false)}
      />

      <CourseDetailSheet
        course={detail}
        semester={semester}
        onClose={() => setDetail(null)}
        onEdit={openEditCourse}
        onDelete={handleDelete}
      />

      {examsVisible && <ExamPanel exams={data.exams ?? []} now={clock}
        enabled={!!prefs.examMode} reminders={prefs.enabled}
        toggle={() => updatePrefs({ examMode: !prefs.examMode })}
        close={() => setExamsVisible(false)}
        save={(exams) => commit((prev) => ({ ...prev, exams }))} />}

      {libraryVisible && <LibraryPanel data={data} close={() => setLibraryVisible(false)} apply={applyLibrary} />}

      {webImportVisible && <WebImportSheet
        visible
        current={data}
        onClose={() => setWebImportVisible(false)}
        onImported={(term) => {
          applyLibrary(switchTerm(data, term));
          showNotice({
            text: `已导入 ${term.courses.length} 门课程`,
            actionLabel: '撤销导入',
            onAction: () => {
              commit((prev) => ({ ...data, todos: prev.todos }));
              setWeek(weekFor(semester, clock));
            },
          });
        }}
      />}

      {recapVisible && <RecapScreen
        campus={campus}
        visible
        semester={semester}
        courses={courses}
        onClose={() => setRecapVisible(false)}
      />}

      {sponsorVisible && <SponsorSheet visible onClose={() => setSponsorVisible(false)} />}

      {pinHintVisible && <PinHintModal
        visible
        accepted={pinAccepted}
        onClose={() => setPinHintVisible(false)}
      />}
    </View>
  );
}

const useStyles = themedStyles(({ colors }) => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { flex: 1 },
  /** 保留每个页签的滚动位置。 */
  page: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  pageHidden: { opacity: 0 },
  /**
   * 一次性提示条：骨架跟 SaveFailedBanner 完全一致（同样的内距、圆角、细描边），
   * 只是语气是中性的 —— 撤销不是出错，别用 danger 那套红。
   */
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 14,
    marginBottom: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.lineStrong,
    backgroundColor: colors.surface,
  },
  noticeText: { flex: 1, fontSize: t.meta, lineHeight: 17, color: colors.ink },
  noticeActionHit: { paddingHorizontal: 8, paddingVertical: 4 },
  noticeAction: { fontSize: t.meta + 0.5, fontWeight: '700', color: colors.primaryInk },
  pressed: { opacity: 0.7 },
  /** 标签栏浮在柔光底上：玻璃底、白描边、大而淡的影；它不盖住正文 */
  tabHolder: {
    paddingHorizontal: 14,
    paddingTop: 4,
    backgroundColor: 'transparent',
  },
  boot: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  bootText: { fontSize: 20, fontWeight: '700', color: colors.ink, letterSpacing: 4 },
}));
