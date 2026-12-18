import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_REMINDER_OPTIONS, clampLead } from './reminders';

const KEY = 'soyo.reminders.v1';

export interface ReminderPrefs {
  enabled: boolean;
  evening?: boolean;
  localWeather?: boolean;
  examMode?: boolean;
  leadMinutes: number;
}

export const DEFAULT_PREFS: ReminderPrefs = {
  enabled: false,
  leadMinutes: DEFAULT_REMINDER_OPTIONS.leadMinutes,
};

export async function loadPrefs(): Promise<ReminderPrefs> {
  const raw = await AsyncStorage.getItem(KEY);
  if (raw === null) return DEFAULT_PREFS;
  const parsed = JSON.parse(raw) as Partial<ReminderPrefs>;
  if (typeof parsed?.enabled !== 'boolean') throw new Error('提醒偏好读取失败');
  return {
    enabled: parsed.enabled,
    evening: parsed.evening === true,
    localWeather: parsed.localWeather === true,
    examMode: parsed.examMode === true,
    leadMinutes: clampLead(parsed.leadMinutes ?? DEFAULT_PREFS.leadMinutes),
  };
}

export async function savePrefs(prefs: ReminderPrefs): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(prefs));
}
