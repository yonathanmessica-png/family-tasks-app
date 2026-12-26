import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Member, ReminderChoice, Task } from './types';

const MEMBERS_KEY = 'family-tasks/members';
const TASKS_KEY = 'family-tasks/tasks';
const ACTIVE_MEMBER_KEY = 'family-tasks/active-member';

export const DEFAULT_MEMBERS: Member[] = [
  { id: 'papa', name: 'Papa', color: '#0f766e', role: 'admin' },
  { id: 'maman', name: 'Maman', color: '#be185d', role: 'admin' },
];

/** Members saved before roles existed: Papa/Maman become admins. */
function migrateMember(raw: Record<string, unknown>): Member {
  const id = String(raw.id ?? Math.random().toString(36).slice(2));
  const name = String(raw.name ?? '?');
  const role =
    raw.role === 'admin' || raw.role === 'normal'
      ? raw.role
      : id === 'papa' || id === 'maman' || /^(papa|maman)$/i.test(name.trim())
        ? 'admin'
        : 'normal';
  return {
    id,
    name,
    color: String(raw.color ?? '#0f766e'),
    role,
  };
}

export async function loadMembers(): Promise<Member[]> {
  try {
    const raw = await AsyncStorage.getItem(MEMBERS_KEY);
    if (!raw) return DEFAULT_MEMBERS;
    const parsed = JSON.parse(raw) as Record<string, unknown>[];
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_MEMBERS;
    const members = parsed.map(migrateMember);
    // Never end up with zero admins: nobody could manage anything.
    if (!members.some((m) => m.role === 'admin')) members[0].role = 'admin';
    return members;
  } catch {
    return DEFAULT_MEMBERS;
  }
}

export async function saveMembers(members: Member[]): Promise<void> {
  await AsyncStorage.setItem(MEMBERS_KEY, JSON.stringify(members));
}

/** Who is using the app on this phone (drives admin/normal rights). */
export async function loadActiveMemberId(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(ACTIVE_MEMBER_KEY);
  } catch {
    return null;
  }
}

export async function saveActiveMemberId(id: string): Promise<void> {
  await AsyncStorage.setItem(ACTIVE_MEMBER_KEY, id);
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
