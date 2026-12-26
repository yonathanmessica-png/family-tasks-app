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

export type NotificationPermissionState = {
  granted: boolean;
  canAskAgain: boolean;
  status: Notifications.PermissionStatus | 'unknown';
};

const UNKNOWN_PERMISSION: NotificationPermissionState = {
  granted: false,
  canAskAgain: true,
  status: 'unknown',
};

function toPermissionState(
  permission: Notifications.NotificationPermissionsStatus,
): NotificationPermissionState {
  return {
    granted: permission.granted,
    canAskAgain: permission.canAskAgain,
    status: permission.status,
  };
}

async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('rappels', {
    name: 'Rappels famille',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    sound: 'default',
  });
}

/** Read the current permission without showing the system prompt. */
export async function getNotificationPermission(): Promise<NotificationPermissionState> {
  try {
    await ensureAndroidChannel();
    return toPermissionState(await Notifications.getPermissionsAsync());
  } catch {
    return UNKNOWN_PERMISSION;
  }
}

/**
 * Ask Android/iOS for notification permission.
 * If the user already refused definitively, Android will not show the
 * prompt again: canAskAgain is then false and the app must send the user
 * to the system settings instead of failing silently.
 */
export async function requestNotificationPermission(): Promise<NotificationPermissionState> {
  try {
    await ensureAndroidChannel();
    const current = await Notifications.getPermissionsAsync();
    if (current.granted || !current.canAskAgain) return toPermissionState(current);
    return toPermissionState(await Notifications.requestPermissionsAsync());
  } catch {
    return UNKNOWN_PERMISSION;
  }
}

export async function ensureNotificationPermission(): Promise<boolean> {
  return (await requestNotificationPermission()).granted;
}

export type ScheduleRemindersResult = {
  ids: string[];
  permission: NotificationPermissionState;
  skippedPast: number;
};

/**
 * Schedule every selected local reminder for a task.
 * Never throws: a notification problem must never block adding a task.
 */
export async function scheduleTaskReminders(
  task: Task,
  members: Member[],
): Promise<ScheduleRemindersResult> {
  const ids: string[] = [];
  let skippedPast = 0;
  const permission = await requestNotificationPermission();
  if (!permission.granted) return { ids, permission, skippedPast };

  const due = new Date(task.dueAt);
  const names = members.map((m) => m.name).join(', ') || 'Famille';
  for (const reminder of task.reminders) {
    const when = reminderDate(task.dueAt, reminder);
    if (!when) {
      skippedPast += 1;
      continue;
    }
    try {
      const id = await Notifications.scheduleNotificationAsync({
        content: {
          title: `Rappel — ${names}`,
          body: `${task.title} · ${due.toLocaleDateString('fr-FR')} à ${due.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`,
          sound: 'default',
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
  return { ids, permission, skippedPast };
}

export type TestNotificationResult = {
  ok: boolean;
  message: string;
  permission: NotificationPermissionState;
};

/**
 * Quick self-test: schedule a notification 10 seconds from now so the user
 * can verify on the phone that permissions + channel + delivery all work.
 */
export async function scheduleTestNotification(): Promise<TestNotificationResult> {
  const permission = await requestNotificationPermission();
  if (!permission.granted) {
    return {
      ok: false,
      permission,
      message: permission.canAskAgain
        ? '🔕 Notification refusée : appuie sur « Autoriser les notifications » et choisis « Autoriser ».'
        : '🔕 Notification refusée définitivement : Android ne redemandera plus. Appuie sur « Ouvrir les réglages pour autoriser » dans l’encadré orange, puis Notifications → Autoriser.',
    };
  }
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Test — Famille',
        body: 'Ça marche ! Les rappels arriveront comme ça. 😎',
        sound: 'default',
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: 10,
        channelId: 'rappels',
      },
    });
    return {
      ok: true,
      permission,
      message: '✅ Notification de test programmée : elle arrive dans 10 secondes.',
    };
  } catch (error) {
    return {
      ok: false,
      permission,
      message: `Impossible de programmer le test : ${error instanceof Error ? error.message : 'erreur inconnue'}`,
    };
  }
}

export async function cancelTaskReminders(task: Task): Promise<void> {
  for (const id of task.notificationIds ?? []) {
    await Notifications.cancelScheduledNotificationAsync(id).catch(() => undefined);
  }
}
