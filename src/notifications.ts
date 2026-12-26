import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { reminderDate, type Member, type Task } from './types';

// Foreground behaviour: show the banner + keep it in the notification list,
// with sound. (SDK 58: shouldShowAlert is deprecated in favour of these.)
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

/**
 * Android channel id. IMPORTANT: once a channel exists on the phone, Android
 * IGNORES any later change to its importance/sound made by the app — only the
 * user can change it in settings. The first version used channel 'rappels';
 * if that channel was created (or later muted/lowered by the system or the
 * user) with a low importance, notifications arrive silently in the shade
 * with no banner and no sound, even though the permission is granted.
 * Using a NEW channel id forces Android to create a fresh channel with the
 * MAX importance below. Never reuse an old id after changing importance.
 */
// v2: the previous 'rappels-famille-max' creation crashed natively (see
// ensureAndroidChannel), so use a fresh id to guarantee a clean channel.
export const ANDROID_CHANNEL_ID = 'rappels-famille-v2';

export type NotificationPermissionState = {
  granted: boolean;
  canAskAgain: boolean;
  status: Notifications.PermissionStatus | 'unknown';
  /** Raw error message if reading/requesting the permission failed. */
  error?: string;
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

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export type AndroidChannelResult = {
  /** True when notifications may use ANDROID_CHANNEL_ID. */
  ready: boolean;
  /** Technical error if channel creation failed (NOT a permission problem). */
  error?: string;
};

/**
 * Create the Android channel BEFORE scheduling anything on it.
 *
 * Never throws: a channel failure must not block notifications — callers
 * fall back to the default channel (trigger without channelId).
 *
 * IMPORTANT (SDK 58 native crash): do NOT pass `sound: 'default'` here.
 * In the native channel manager, the channel `sound` field is treated as a
 * custom sound *filename* (only the serializer ever outputs 'default'), and
 * passing it makes the native side call setSound(uri, null audioAttributes),
 * which crashed on the user's phone with a NullPointerException inside
 * ExpoNotificationChannelManager.setNotificationChannelAsync. Omitting
 * `sound` entirely keeps Android's default notification sound. Same caution
 * for the other optional fields (bypassDnd, lockscreenVisibility,
 * enableVibrate…): only the fields from the official docs example are sent.
 */
export async function ensureAndroidChannel(): Promise<AndroidChannelResult> {
  if (Platform.OS !== 'android') return { ready: false };
  try {
    await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
      name: 'Rappels famille',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#4338ca',
    });
    return { ready: true };
  } catch (error) {
    return { ready: false, error: errorMessage(error) };
  }
}

/**
 * Read the current permission without showing the system prompt.
 * Deliberately does NOT create the Android channel: a channel failure is
 * not a permission refusal and must never be reported as one.
 */
export async function getNotificationPermission(): Promise<NotificationPermissionState> {
  try {
    return toPermissionState(await Notifications.getPermissionsAsync());
  } catch (error) {
    return { ...UNKNOWN_PERMISSION, error: errorMessage(error) };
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
    const current = await Notifications.getPermissionsAsync();
    if (current.granted || !current.canAskAgain) return toPermissionState(current);
    return toPermissionState(await Notifications.requestPermissionsAsync());
  } catch (error) {
    return { ...UNKNOWN_PERMISSION, error: errorMessage(error) };
  }
}

export async function ensureNotificationPermission(): Promise<boolean> {
  return (await requestNotificationPermission()).granted;
}

function reminderContent(title: string, body: string): Notifications.NotificationContentInput {
  return {
    title,
    body,
    sound: 'default',
    // Android: heads-up banner even on older Android versions.
    priority: Notifications.AndroidNotificationPriority.MAX,
    vibrate: [0, 250, 250, 250],
    color: '#4338ca',
  };
}

export type ScheduleRemindersResult = {
  ids: string[];
  permission: NotificationPermissionState;
  skippedPast: number;
  /** Every scheduling error, in plain text — never swallowed silently. */
  errors: string[];
};

/**
 * Schedule every selected local reminder for a task.
 * Never throws: a notification problem must never block adding a task,
 * but every error is returned so the UI can show it in French.
 */
export async function scheduleTaskReminders(
  task: Task,
  members: Member[],
): Promise<ScheduleRemindersResult> {
  const ids: string[] = [];
  const errors: string[] = [];
  let skippedPast = 0;
  const permission = await requestNotificationPermission();
  if (permission.error) errors.push(`Permission : ${permission.error}`);
  if (!permission.granted) return { ids, permission, skippedPast, errors };

  const channel = await ensureAndroidChannel();
  if (channel.error) {
    errors.push(
      `Canal Android non créé (${channel.error}) — rappels programmés sur le canal par défaut.`,
    );
  }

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
        content: reminderContent(
          `Rappel — ${names}`,
          `${task.title} · ${due.toLocaleDateString('fr-FR')} à ${due.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`,
        ),
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: when,
          ...(channel.ready ? { channelId: ANDROID_CHANNEL_ID } : {}),
        },
      });
      ids.push(id);
    } catch (error) {
      errors.push(`Rappel ${reminder} : ${errorMessage(error)}`);
    }
  }
  return { ids, permission, skippedPast, errors };
}

export type TestNotificationResult = {
  ok: boolean;
  message: string;
  permission: NotificationPermissionState;
};

/**
 * Self-test that distinguishes "not scheduled" from "scheduled but not shown":
 *  1. an IMMEDIATE notification (channel-aware trigger, delivered now);
 *  2. one in 10 seconds (time-interval trigger).
 * The returned message shows both identifiers, the exact expected time and
 * how many notifications Android currently holds as scheduled, so the user
 * can tell whether scheduling worked even if no banner appeared.
 */
export async function scheduleTestNotification(): Promise<TestNotificationResult> {
  const permission = await requestNotificationPermission();
  if (!permission.granted) {
    return {
      ok: false,
      permission,
      message: permission.error
        ? `⚠️ Impossible de vérifier la permission des notifications : ${permission.error}`
        : permission.canAskAgain
          ? '🔕 Notification refusée : appuie sur « Autoriser les notifications » et choisis « Autoriser ».'
          : '🔕 Notification refusée définitivement : Android ne redemandera plus. Appuie sur « Ouvrir les réglages pour autoriser » dans l’encadré orange, puis Notifications → Autoriser.',
    };
  }

  const lines: string[] = [];
  const errors: string[] = [];

  const channel = await ensureAndroidChannel();
  if (channel.error) {
    errors.push(
      `Canal Android non créé (${channel.error}) — test envoyé sur le canal par défaut, ce n’est pas un problème de permission.`,
    );
  }

  // 1) Immediate delivery on the channel.
  try {
    const immediateId = await Notifications.scheduleNotificationAsync({
      content: reminderContent(
        'Test immédiat — Famille',
        'Si tu vois ça, les notifications marchent ! 😎',
      ),
      trigger: channel.ready ? { channelId: ANDROID_CHANNEL_ID } : null,
    });
    lines.push(`📩 Notification immédiate envoyée (id ${immediateId.slice(0, 8)}…).`);
  } catch (error) {
    errors.push(`Test immédiat : ${errorMessage(error)}`);
  }

  // 2) In 10 seconds, so the user can leave the app / lock the screen.
  const expectedAt = new Date(Date.now() + 10_000);
  try {
    const delayedId = await Notifications.scheduleNotificationAsync({
      content: reminderContent(
        'Test dans 10 secondes — Famille',
        'Ça marche ! Les rappels arriveront comme ça. 😎',
      ),
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: 10,
        ...(channel.ready ? { channelId: ANDROID_CHANNEL_ID } : {}),
      },
    });
    lines.push(
      `⏰ Deuxième notification programmée pour ${expectedAt.toLocaleTimeString('fr-FR')} (id ${delayedId.slice(0, 8)}…).`,
    );
  } catch (error) {
    errors.push(`Test dans 10 secondes : ${errorMessage(error)}`);
  }

  // Proof of scheduling, straight from Android's own list.
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    lines.push(
      `🗂️ Android garde ${scheduled.length} notification${scheduled.length > 1 ? 's' : ''} programmée${scheduled.length > 1 ? 's' : ''} pour cette appli.`,
    );
  } catch (error) {
    errors.push(`Vérification des notifications programmées : ${errorMessage(error)}`);
  }

  if (errors.length > 0) {
    lines.push(`⚠️ Erreurs : ${errors.join(' · ')}`);
  }
  lines.push(
    '👉 Sors de l’appli ou verrouille l’écran tout de suite : la bannière se voit surtout hors de l’appli. Pense aussi à baisser le volet des notifications pour vérifier.',
  );

  return { ok: errors.length === 0, permission, message: lines.join('\n') };
}

export async function cancelTaskReminders(task: Task): Promise<void> {
  for (const id of task.notificationIds ?? []) {
    await Notifications.cancelScheduledNotificationAsync(id).catch(() => undefined);
  }
}
