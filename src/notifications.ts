import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { reminderDate, type Member, type Task } from './types';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function ensureNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('rappels', {
      name: 'Rappels famille',
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted;
}

/** Schedule the local reminder for a task. Returns the notification id, if any. */
export async function scheduleTaskReminder(
  task: Task,
  member: Member | undefined,
): Promise<string | undefined> {
  const when = reminderDate(task);
  if (!when) return undefined;
  const granted = await ensureNotificationPermission();
  if (!granted) return undefined;
  const due = new Date(task.dueAt);
  return Notifications.scheduleNotificationAsync({
    content: {
      title: `Rappel — ${member?.name ?? 'Famille'}`,
      body: `${task.title} · ${due.toLocaleDateString('fr-FR')} à ${due.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`,
      sound: true,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: when,
      channelId: 'rappels',
    },
  });
}

export async function cancelTaskReminder(task: Task): Promise<void> {
  if (task.notificationId) {
    await Notifications.cancelScheduledNotificationAsync(task.notificationId).catch(() => undefined);
  }
}
