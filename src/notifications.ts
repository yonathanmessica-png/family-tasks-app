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
  try {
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
  } catch {
    return false;
  }
}

/**
 * Schedule every selected local reminder for a task.
 * Never throws: a notification problem must never block adding a task.
 * Returns the notification ids that were actually scheduled.
 */
export async function scheduleTaskReminders(task: Task, members: Member[]): Promise<string[]> {
  const ids: string[] = [];
  try {
    const granted = await ensureNotificationPermission();
    if (!granted) return ids;
    const due = new Date(task.dueAt);
    const names = members.map((m) => m.name).join(', ') || 'Famille';
    for (const reminder of task.reminders) {
      const when = reminderDate(task.dueAt, reminder);
      if (!when) continue;
      try {
        const id = await Notifications.scheduleNotificationAsync({
          content: {
            title: `Rappel — ${names}`,
            body: `${task.title} · ${due.toLocaleDateString('fr-FR')} à ${due.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`,
            sound: true,
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: when,
            channelId: 'rappels',
          },
        });
        ids.push(id);
      } catch {
        // Skip this reminder, keep the others.
      }
    }
  } catch {
    // Notifications unavailable (e.g. Expo Go limits): the task still exists.
  }
  return ids;
}

/**
 * Quick self-test: schedule a notification 10 seconds from now so the user
 * can verify on the phone that permissions + channel + delivery all work.
 * Returns a French status message to display.
 */
export async function scheduleTestNotification(): Promise<string> {
  try {
    const granted = await ensureNotificationPermission();
    if (!granted) {
      return 'Notifications refusées : autorise-les dans les réglages du téléphone pour cette appli.';
    }
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Test — Famille',
        body: 'Ça marche ! Les rappels arriveront comme ça. 😎',
        sound: true,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: 10,
        channelId: 'rappels',
      },
    });
    return 'Notification de test programmée : elle arrive dans 10 secondes.';
  } catch (error) {
    return `Impossible de programmer le test : ${error instanceof Error ? error.message : 'erreur inconnue'}`;
  }
}

export async function cancelTaskReminders(task: Task): Promise<void> {
  for (const id of task.notificationIds ?? []) {
    await Notifications.cancelScheduledNotificationAsync(id).catch(() => undefined);
  }
}
