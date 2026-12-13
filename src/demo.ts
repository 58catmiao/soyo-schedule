import { Platform } from 'react-native';
import { AppData, Course } from './types';
import { makeInitialSemester } from './seed';

/**
 * 设计验收用的示例课表。
 *
 * 只在开发版的网页端、且地址带 `?demo=1` 时才塞进去：设计台要靠它看课块里的
 * 课程名 / 地点 / 老师排得下排不下，真机上的空课表不该被这些数据污染。
 * 一周里故意放了长课名、一节、两节连堂、四节连堂和没填地点的课，把分行逻辑压满。
 */

export function demoRequested(): boolean {
  if (!__DEV__ || Platform.OS !== 'web') return false;
  if (typeof window === 'undefined') return false;
  return String(window.location?.search ?? '').includes('demo=1');
}

function demoParam(name: string): string {
  if (!demoRequested() || typeof window === 'undefined') return '';
  return new URLSearchParams(window.location.search).get(name) ?? '';
}

/** 设计验收用：地址上带某个开关就返回 true（`&open=1` 之类），发布版永远 false */
export function demoFlag(name: string): boolean {
  return demoParam(name) === '1';
}

const COLORS = ['#D9E6F8', '#FAD9D8', '#D5EDDD', '#FBEFC6', '#E4DCF8', '#FADCC6', '#CFEDEC'];

function course(
  id: string,
  name: string,
  weekday: Course['weekday'],
  periodStart: number,
  periodEnd: number,
  teacher?: string,
  location?: string
): Course {
  return {
    id,
    name,
    weekday,
    periodStart,
    periodEnd,
    teacher,
    location,
    weeks: Array.from({ length: 20 }, (_, i) => i + 1),
    color: COLORS[Number(id.replace(/\D/g, '')) % COLORS.length],
  };
}

export function demoData(): AppData {
  const courses: Course[] = [
    course('c0', '高等数学（上）', 1, 1, 2, '贾全利', '主校区 材_406'),
    course('c1', '大学物理', 1, 3, 4, '王建国', '主校区 理_210'),
    course('c2', '材料研究方法', 1, 5, 6, '范冰冰', '主校区 材_406'),
    course('c3', '体育', 1, 7, 8, '李强', '主校区 田径场'),
    course('c4', '大学英语', 2, 1, 2, '张敏', '主校区 南2_404 (智慧教室)'),
    course('c5', '数据结构与算法', 2, 3, 4, '陈晓明', '主校区 计_301'),
    course('c6', '马克思主义基本原理', 2, 5, 7, '刘芳', '主校区 文_108'),
    course('c7', '材料科学与工程实验', 3, 1, 4, '赵鹏', '主校区 实验楼 A302'),
    course('c8', '线性代数', 3, 5, 6, '孙丽', '主校区 理_105'),
    course('c9', '自习', 3, 9, 10, undefined, '图书馆 4F'),
    course('c10', '工程制图', 4, 1, 2, '周涛', '主校区 机_206'),
    course('c11', '大学体育（羽毛球）', 4, 3, 4, '吴刚', '主校区 体育馆'),
    course('c12', '概率论与数理统计', 4, 5, 6, '郑海燕', '主校区 理_302'),
    course('c13', '班团活动', 5, 1, 2, undefined, undefined),
    course('c14', '计算机程序设计', 5, 3, 4, '马云飞', '主校区 计_205'),
    course('c15', '专业导论', 5, 5, 6, '何静', '主校区 文_201'),
  ];

  // 设计验收用 `&overlap=1`：周四 3–4 节再叠一门课，看两门课撞在同一格时是不是真并排
  if (demoFlag('overlap')) {
    courses.push(course('c16', '形势与政策', 4, 3, 4, '孙倩', '主校区 体_203'));
  }

  return {
    semester: { ...makeInitialSemester(), name: '2026 秋' },
    courses,
    todos: [
      { id: 't1', title: '交高数作业', date: new Date().toISOString().slice(0, 10), done: false },
    ],
  };
}
