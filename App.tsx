import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { AppData, Course, WEEKDAY_LABELS, Weekday } from './src/types';
import { addDays, dateOf, parseISODate, toISODate, weekOfDate } from './src/schedule';
import { makeInitialSemester } from './src/seed';
import { demoData, demoFlag, demoRequested } from './src/demo';
import { loadData } from './src/storage';
import { DEFAULT_PREFS, ReminderPrefs, loadPrefs, savePrefs } from './src/reminderPrefs';
import { clampLead } from './src/reminders';
import {
  openAppSettings,
  openAutoStartSettings,
  openBatteryOptimizationSettings,
} from './src/permissions';
import { describeDate } from './src/todos';
import { colors } from './src/theme';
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
import {
  Weather,
  fetchWeather,
  loadCachedWeather,
  reminderLine,
  saveWeather,
} from './src/weather';
import { currentCoords } from './src/location';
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

export default function App() {
  const bottomPad = safeBottom();
  const [data, setData] = useState<AppData | null>(null);
  /** 落盘：只有 commit 点过的改动才写；写失败会把提示翻到界面上，留一次重试 */
  const { markDirty, saveFailed, retry: retrySave } = usePersistData(data);
  const [tab, setTab] = useState<Tab>('week');
  const [week, setWeek] = useState(1);
  const [sheetVisible, setSheetVisible] = useState(false);
  const [editing, setEditing] = useState<Course | null>(null);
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
  /** 今天的天气：取不到就是 null，提醒卡少一行天气而已，不影响提醒本身 */
  const [weather, setWeather] = useState<Weather | null>(null);
  /** 走表用的「现在」：顶端提醒卡靠它算还有几分钟上课，每 30 秒刷一次 */
  const [clock, setClock] = useState<Date>(() => new Date());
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

  const {
    permission,
    permissions,
    permissionSheetVisible,
    setPermissionSheetVisible,
    scheduledCount,
    testState,
    nextReminderLabel,
    invalidateSchedule,
    handleRequestNotifications,
    handleRequestExactAlarm,
    handleTestReminder,
  } = useReminderScheduling(data, prefs, reminderLine(weather));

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
      const loadedPrefs = await loadPrefs();
      if (!cancelled) setPrefs(loadedPrefs);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const loaded = await loadData();
      if (cancelled) return;
      // 第一次打开是空课表：不塞示例数据，让用户自己导入或用 ＋ 添加。
      // 例外只有一个：开发版网页端带 ?demo=1（设计验收要看真实排版）
      const next: AppData =
        loaded ?? (demoRequested() ? demoData() : { semester: makeInitialSemester(), courses: [] });
      setData(next);
      setWeek(clampWeek(weekOfDate(new Date(), next.semester), next.semester.totalWeeks));
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  /** 总周数被改小之后，当前周可能已经越界，收回到有效范围里 */
  useEffect(() => {
    if (!data) return;
    setWeek((w) => clampWeek(w, data.semester.totalWeeks));
  }, [data]);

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

  /**
   * 天气：先把上次存下的填上（打开就有数字），再在后台取一次新的。
   * 定位和取数都不该挡住界面，失败就用缓存顶着，提醒卡的天气那行少一行而已。
   */
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const cached = await loadCachedWeather();
      if (!cancelled && cached) setWeather(cached);
      try {
        const { coords } = await currentCoords();
        const fresh = await fetchWeather(coords);
        if (cancelled) return;
        setWeather(fresh);
        await saveWeather(fresh);
      } catch {
        // 取不到就算了：缓存还在就继续用，没缓存就只是不显示天气
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  /** 走表：顶端提醒卡要判断「还有几分钟上课」，界面开着的时候每 30 秒对一次时间 */
  useEffect(() => {
    const timer = setInterval(() => setClock(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const handleToggleReminders = (enabled: boolean) => {
    const next = { ...prefs, enabled };
    setPrefs(next);
    void savePrefs(next);
  };

  const handleLeadChange = (minutes: number) => {
    const next = { ...prefs, leadMinutes: clampLead(minutes) };
    setPrefs(next);
    void savePrefs(next);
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

  if (!data) {
    return (
      <View style={styles.root}>
        <StatusBar style="dark" />
        <View style={styles.boot}>
          <Text style={styles.bootText}>soyo</Text>
        </View>
      </View>
    );
  }

  const { semester, courses } = data;
  const totalWeeks = semester.totalWeeks;
  const currentWeek = clampWeek(weekOfDate(new Date(), semester), totalWeeks);
  /** 底图跟着日期和学期周次自己换，用户不用选 */
  const skin = skinFor(clock, semester);

  /** 空课表不弹回顾：一屏接一屏的空白没人想翻 */
  const openRecap = () => {
    if (!hasRecap(buildRecap(semester, courses))) return;
    setRecapVisible(true);
  };

  const openAddCourse = () => {
    setEditing(null);
    setAddPrefill(null);
    setSheetVisible(true);
  };

  /** 点空白格：先问加课还是加待办，不直接替用户选 */
  const openBlankSlot = (weekday: Weekday, period: number) => {
    setSlot({ weekday, period, date: toISODate(dateOf(week, weekday, semester)) });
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

  const openEditCourse = (course: Course) => {
    setDetail(null);
    setEditing(course);
    setSheetVisible(true);
  };

  /** 新增和编辑共用一个表单：id 已存在就替换 */
  const handleSaveCourse = (course: Course) => {
    commit((prev) => {
      const exists = prev.courses.some((c) => c.id === course.id);
      return {
        ...prev,
        courses: exists
          ? prev.courses.map((c) => (c.id === course.id ? course : c))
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

  const handleClearCourses = () => {
    commit((prev) => ({ ...prev, courses: [] }));
    invalidateSchedule();
  };

  const handleImported = (nextSemester: AppData['semester'], nextCourses: Course[]) => {
    commit(() => ({ semester: nextSemester, courses: nextCourses }));
    setWeek(clampWeek(weekOfDate(new Date(), nextSemester), nextSemester.totalWeeks));
    setWebImportVisible(false);
    // 课表整个换了，通知要重排
    invalidateSchedule();
  };

  const handleShiftStart = (days: number) => {
    commit((prev) => ({
      ...prev,
      semester: {
        ...prev.semester,
        startDate: toISODate(addDays(parseISODate(prev.semester.startDate), days)),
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
    <View style={styles.root}>
      {/* 季节底图：照片和薄纱在 scripts/bake-skin-assets.py 里已经合成在一张图上 */}
      <Image source={skin.bg} style={styles.glow} resizeMode="cover" />
      <StatusBar style="dark" />

      <View style={styles.content}>
        {tab === 'week' ? (
          <WeekScreen
            semester={semester}
            courses={courses}
            week={week}
            currentWeek={currentWeek}
            reminderEnabled={prefs.enabled}
            leadMinutes={prefs.leadMinutes}
            scheduledCount={scheduledCount}
            todos={data.todos ?? []}
            onWeekChange={(w) => setWeek(Math.min(Math.max(1, w), totalWeeks))}
            onPressCourse={(c) => setDetail(c)}
            onPressBlank={openBlankSlot}
            onLongPressCourse={(c) => {
              // 单击看详情、长按直接改：原来两个手势都只是打开详情，长按等于白按
              setEditing(c);
              setSheetVisible(true);
            }}
            onOpenImport={() => setWebImportVisible(true)}
            onOpenSettings={() => setTab('settings')}
            onAddCourse={openAddCourse}
          />
        ) : null}

        {tab === 'todos' ? (
          <TodosScreen
            todos={data.todos ?? []}
            today={toISODate(new Date())}
            onCreate={() => openNewTodo()}
            onOpenTodo={openTodo}
            onToggleTodo={toggleTodo}
          />
        ) : null}

        {tab === 'settings' ? (
          <SettingsScreen
            semester={semester}
            courseCount={courses.length}
            prefs={prefs}
            permission={permission}
            permissions={permissions}
            scheduledCount={scheduledCount}
            nextReminderLabel={nextReminderLabel}
            testState={testState}
            onToggleReminders={handleToggleReminders}
            onLeadChange={handleLeadChange}
            onTestReminder={() => {
              void handleTestReminder();
            }}
            onOpenPermissionGuide={() => setPermissionSheetVisible(true)}
            onOpenImport={() => setWebImportVisible(true)}
            onOpenRecap={openRecap}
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
        ) : null}
      </View>

      {saveFailed ? <SaveFailedBanner onRetry={retrySave} /> : null}

      <View style={[styles.tabHolder, { paddingBottom: bottomPad + 10 }]}>
        <TabBar value={tab} onChange={setTab} />
      </View>

      <AddCourseSheet
        visible={sheetVisible}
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
      />

      <SlotActionSheet
        visible={slot !== null}
        slotLabel={slot ? `周${WEEKDAY_LABELS[slot.weekday]} 第 ${slot.period} 节` : ''}
        dateLabel={slot ? describeDate(slot.date, toISODate(new Date())) : ''}
        onAddCourse={handleAddCourseFromSlot}
        onAddTodo={handleAddTodoFromSlot}
        onClose={() => setSlot(null)}
      />

      <AddTodoSheet
        visible={todoSheetVisible}
        date={todoDate}
        today={toISODate(new Date())}
        initial={editingTodo}
        onClose={closeTodoSheet}
        onSave={saveTodo}
        onDelete={editingTodo ? () => deleteTodo(editingTodo.id) : undefined}
      />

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

      <WebImportSheet
        visible={webImportVisible}
        semester={semester}
        onClose={() => setWebImportVisible(false)}
        onImported={handleImported}
      />

      <RecapScreen
        visible={recapVisible}
        semester={semester}
        courses={courses}
        onClose={() => setRecapVisible(false)}
      />

      <SponsorSheet visible={sponsorVisible} onClose={() => setSponsorVisible(false)} />

      <PinHintModal
        visible={pinHintVisible}
        accepted={pinAccepted}
        onClose={() => setPinHintVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  glow: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, width: '100%', height: '100%' },
  content: { flex: 1 },
  /** 标签栏浮在柔光底上：玻璃底、白描边、大而淡的影；它不盖住正文 */
  tabHolder: {
    paddingHorizontal: 14,
    paddingTop: 4,
    backgroundColor: 'transparent',
  },
  boot: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  bootText: { fontSize: 20, fontWeight: '700', color: colors.ink, letterSpacing: 4 },
});
