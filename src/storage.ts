import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Member, Task } from './types';

const MEMBERS_KEY = 'family-tasks/members';
const TASKS_KEY = 'family-tasks/tasks';

export const DEFAULT_MEMBERS: Member[] = [
  { id: 'papa', name: 'Papa', color: '#2563eb' },
  { id: 'maman', name: 'Maman', color: '#db2777' },
];

export async function loadMembers(): Promise<Member[]> {
  try {
    const raw = await AsyncStorage.getItem(MEMBERS_KEY);
    return raw ? (JSON.parse(raw) as Member[]) : DEFAULT_MEMBERS;
  } catch {
    return DEFAULT_MEMBERS;
  }
}

export async function saveMembers(members: Member[]): Promise<void> {
  await AsyncStorage.setItem(MEMBERS_KEY, JSON.stringify(members));
}

export async function loadTasks(): Promise<Task[]> {
  try {
    const raw = await AsyncStorage.getItem(TASKS_KEY);
    return raw ? (JSON.parse(raw) as Task[]) : [];
  } catch {
    return [];
  }
}

export async function saveTasks(tasks: Task[]): Promise<void> {
  await AsyncStorage.setItem(TASKS_KEY, JSON.stringify(tasks));
}
