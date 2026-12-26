import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Member, ReminderChoice, Task } from './types';

const MEMBERS_KEY = 'family-tasks/members';
const TASKS_KEY = 'family-tasks/tasks';

export const DEFAULT_MEMBERS: Member[] = [
  { id: 'papa', name: 'Papa', color: '#4f46e5' },
  { id: 'maman', name: 'Maman', color: '#db2777' },
];

export async function loadMembers(): Promise<Member[]> {
  try {
    const raw = await AsyncStorage.getItem(MEMBERS_KEY);
    const parsed = raw ? (JSON.parse(raw) as Member[]) : DEFAULT_MEMBERS;
    return parsed.length > 0 ? parsed : DEFAULT_MEMBERS;
  } catch {
    return DEFAULT_MEMBERS;
  }
}

export async function saveMembers(members: Member[]): Promise<void> {
  await AsyncStorage.setItem(MEMBERS_KEY, JSON.stringify(members));
}

/** Migrate tasks saved by the first prototype (single member / single reminder). */
function migrateTask(raw: Record<string, unknown>): Task {
  const memberIds = Array.isArray(raw.memberIds)
    ? (raw.memberIds as string[])
    : typeof raw.memberId === 'string'
      ? [raw.memberId]
      : [];
  const reminders = Array.isArray(raw.reminders)
    ? (raw.reminders as ReminderChoice[])
    : typeof raw.reminder === 'string' && raw.reminder !== 'aucun'
      ? [raw.reminder as ReminderChoice]
      : [];
  const notificationIds = Array.isArray(raw.notificationIds)
    ? (raw.notificationIds as string[])
    : typeof raw.notificationId === 'string'
      ? [raw.notificationId]
      : [];
  return {
    id: String(raw.id ?? Math.random().toString(36).slice(2)),
    title: String(raw.title ?? ''),
    memberIds,
    dueAt: String(raw.dueAt ?? new Date().toISOString()),
    reminders,
    done: Boolean(raw.done),
    notificationIds,
    createdAt: String(raw.createdAt ?? new Date().toISOString()),
  };
}

export async function loadTasks(): Promise<Task[]> {
  try {
    const raw = await AsyncStorage.getItem(TASKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Record<string, unknown>[];
    return Array.isArray(parsed) ? parsed.map(migrateTask) : [];
  } catch {
    return [];
  }
}

export async function saveTasks(tasks: Task[]): Promise<void> {
  await AsyncStorage.setItem(TASKS_KEY, JSON.stringify(tasks));
}
