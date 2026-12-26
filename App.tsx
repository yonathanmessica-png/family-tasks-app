import DateTimePicker from '@react-native-community/datetimepicker';
import { StatusBar } from 'expo-status-bar';
import * as Notifications from 'expo-notifications';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  FlatList,
  Linking,
  Platform,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  cancelTaskReminders,
  getNotificationPermission,
  requestNotificationPermission,
  scheduleTaskReminders,
  scheduleTestNotification,
  type NotificationPermissionState,
} from './src/notifications';
import { loadMembers, loadTasks, saveMembers, saveTasks } from './src/storage';
import {
  REMINDER_LABELS,
  REMINDER_ORDER,
  REMINDER_SHORT_LABELS,
  type Member,
  type ReminderChoice,
  type Task,
} from './src/types';

const MEMBER_COLORS = ['#4f46e5', '#db2777', '#059669', '#d97706', '#7c3aed', '#0891b2', '#dc2626', '#65a30d'];
const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

function dayLabel(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const tomorrow = new Date(today.getTime() + 86400000);
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  const time = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  if (same(d, today)) return `Aujourd'hui · ${time}`;
  if (same(d, tomorrow)) return `Demain · ${time}`;
  return `${d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })} · ${time}`;
}

function Avatar({ member, size = 34 }: { member: Member; size?: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: member.color,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: '#fff', fontWeight: '800', fontSize: size * 0.45 }}>
        {member.name.trim().charAt(0).toUpperCase() || '?'}
      </Text>
    </View>
  );
}

export default function App() {
  const [members, setMembers] = useState<Member[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [filterMemberId, setFilterMemberId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const [title, setTitle] = useState('');
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [dueAt, setDueAt] = useState<Date>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(8, 0, 0, 0);
    return d;
  });
  const [reminders, setReminders] = useState<ReminderChoice[]>(['veille', 'matin']);
  const [picker, setPicker] = useState<'date' | 'time' | null>(null);
  const [newMemberName, setNewMemberName] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [notificationPermission, setNotificationPermission] =
    useState<NotificationPermissionState | null>(null);
  // Visible result shown INSIDE the orange banner, right under the button:
  // a press must never look like it did nothing.
  const [permissionFeedback, setPermissionFeedback] = useState<string | null>(null);
  const [permissionBusy, setPermissionBusy] = useState(false);
  const [testingNotification, setTestingNotification] = useState(false);
  const wasDeniedRef = useRef(false);
  const listRef = useRef<FlatList<Task>>(null);

  useEffect(() => {
    (async () => {
      const [m, t] = await Promise.all([loadMembers(), loadTasks()]);
      setMembers(m);
      setTasks(t);
      setSelectedMemberIds(m[0] ? [m[0].id] : []);
      setLoaded(true);
      // Check only: do not pop the system prompt on first launch without
      // context. The banner below explains and lets the user ask.
      const permission = await getNotificationPermission();
      wasDeniedRef.current = !permission.granted;
      setNotificationPermission(permission);
    })();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        // Coming back (e.g. from Android settings): re-check immediately.
        getNotificationPermission()
          .then((permission) => {
            setNotificationPermission(permission);
            if (permission.granted && wasDeniedRef.current) {
              setPermissionFeedback(null);
              setFeedback('✅ Notifications autorisées. Teste avec le lien ci-dessous.');
            } else if (!permission.granted) {
              setPermissionFeedback(
                '🔕 Toujours refusées. Dans les réglages d’Expo Go : Notifications → active « Autoriser les notifications ».',
              );
            }
            wasDeniedRef.current = !permission.granted;
          })
          .catch(() => undefined);
      }
    });
    // Proof on screen when a notification is actually delivered while the
    // app is open: distinguishes "scheduled" from "shown".
    const received = Notifications.addNotificationReceivedListener((notification) => {
      setFeedback(
        `📩 Notification reçue à l'instant : « ${notification.request.content.title ?? ''} » — ça marche !`,
      );
    });
    return () => {
      subscription.remove();
      received.remove();
    };
  }, []);

  const memberById = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const allSelected = members.length > 0 && selectedMemberIds.length === members.length;
  const remaining = tasks.filter((t) => !t.done).length;

  const visibleTasks = useMemo(() => {
    const list = tasks.filter((t) => !filterMemberId || t.memberIds.includes(filterMemberId));
    return [...list].sort((a, b) => {
      if (a.done !== b.done) return a.done ? 1 : -1;
      return a.dueAt.localeCompare(b.dueAt);
    });
  }, [tasks, filterMemberId]);

  async function persistTasks(next: Task[]) {
    setTasks(next);
    await saveTasks(next).catch(() => undefined);
  }

  function toggleMember(id: string) {
    setError(null);
    setSelectedMemberIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  function toggleReminder(choice: ReminderChoice) {
    setReminders((prev) =>
      prev.includes(choice) ? prev.filter((x) => x !== choice) : [...prev, choice],
    );
  }

  async function addMember() {
    const name = newMemberName.trim();
    if (!name) return;
    const member: Member = {
      id: uid(),
      name,
      color: MEMBER_COLORS[members.length % MEMBER_COLORS.length],
    };
    const next = [...members, member];
    setMembers(next);
    setNewMemberName('');
    setSelectedMemberIds((prev) => [...prev, member.id]);
    await saveMembers(next).catch(() => undefined);
  }

  async function addTask() {
    if (adding) return;
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Écris d’abord ce qu’il faut faire, par exemple « Devoirs de géométrie ».');
      return;
    }
    if (selectedMemberIds.length === 0) {
      setError('Choisis pour qui c’est : une personne, plusieurs, ou toute la famille.');
      return;
    }
    setAdding(true);
    setError(null);
    setFeedback(null);
    const task: Task = {
      id: uid(),
      title: cleanTitle,
      memberIds: [...selectedMemberIds],
      dueAt: dueAt.toISOString(),
      reminders: REMINDER_ORDER.filter((r) => reminders.includes(r)),
      done: false,
      notificationIds: [],
      createdAt: new Date().toISOString(),
    };
    // Save the task FIRST: a notification problem must never block adding it.
    const withTask = [task, ...tasks];
    await persistTasks(withTask);
    setTitle('');
    const names = task.memberIds.map((id) => memberById.get(id)?.name).filter(Boolean).join(', ');
    setFeedback(`✅ Tâche ajoutée pour ${names}.`);
    // Then schedule every selected reminder (best effort, never throws).
    const scheduled = await scheduleTaskReminders(
      task,
      task.memberIds.map((id) => memberById.get(id)).filter((m): m is Member => Boolean(m)),
    );
    setNotificationPermission(scheduled.permission);
    if (scheduled.ids.length > 0) {
      const updated = { ...task, notificationIds: scheduled.ids };
      await persistTasks(withTask.map((t) => (t.id === task.id ? updated : t)));
      setFeedback(
        `✅ Tâche ajoutée pour ${names} · ${scheduled.ids.length} rappel${scheduled.ids.length > 1 ? 's' : ''} programmé${scheduled.ids.length > 1 ? 's' : ''}.`,
      );
    } else if (task.reminders.length > 0 && !scheduled.permission.granted) {
      setFeedback(
        `✅ Tâche ajoutée pour ${names}. 🔕 Rappels non programmés : les notifications sont refusées. Autorise-les dans l’encadré ci-dessus.`,
      );
    } else if (task.reminders.length > 0 && scheduled.errors.length > 0) {
      setFeedback(
        `✅ Tâche ajoutée pour ${names}. ⚠️ Rappels non programmés, erreur : ${scheduled.errors.join(' · ')}`,
      );
    } else if (task.reminders.length > 0) {
      setFeedback(
        `✅ Tâche ajoutée pour ${names}. Rappels non programmés : l’heure du rappel est déjà passée.`,
      );
    }
    if (scheduled.ids.length > 0 && scheduled.errors.length > 0) {
      setFeedback(
        (prev) => `${prev ?? ''} ⚠️ Certains rappels ont échoué : ${scheduled.errors.join(' · ')}`,
      );
    }
    setAdding(false);
  }

  async function toggleDone(task: Task) {
    if (!task.done) {
      await cancelTaskReminders(task);
      await persistTasks(
        tasks.map((t) => (t.id === task.id ? { ...t, done: true, notificationIds: [] } : t)),
      );
    } else {
      const reopened: Task = { ...task, done: false, notificationIds: [] };
      const scheduled = await scheduleTaskReminders(
        reopened,
        reopened.memberIds.map((id) => memberById.get(id)).filter((m): m is Member => Boolean(m)),
      );
      setNotificationPermission(scheduled.permission);
      await persistTasks(
        tasks.map((t) =>
          t.id === task.id ? { ...reopened, notificationIds: scheduled.ids } : t,
        ),
      );
    }
  }

  async function deleteTask(task: Task) {
    await cancelTaskReminders(task);
    await persistTasks(tasks.filter((t) => t.id !== task.id));
  }

  async function testNotification() {
    if (testingNotification) return;
    setTestingNotification(true);
    setFeedback('⏳ Programmation de la notification de test…');
    try {
      const result = await scheduleTestNotification();
      setNotificationPermission(result.permission);
      wasDeniedRef.current = !result.permission.granted;
      setFeedback(result.message);
      if (!result.permission.granted) setPermissionFeedback(result.message);
    } finally {
      setTestingNotification(false);
    }
  }

  async function openNotificationSettings() {
    // Immediate visible feedback BEFORE leaving the app.
    setPermissionFeedback(
      '⚙️ Ouverture des réglages… Active Notifications → « Autoriser les notifications », puis reviens ici.',
    );
    try {
      await Linking.openSettings();
    } catch {
      setPermissionFeedback(
        '⚠️ Impossible d’ouvrir les réglages automatiquement. À la main : Paramètres → Applications → Expo Go → Notifications → Autoriser.',
      );
    }
  }

  /**
   * Main banner button. Every press produces something visible:
   * - canAskAgain false (refused definitively): Android shows NO dialog
   *   anymore, so go straight to the system settings.
   * - canAskAgain true: show the system prompt and report the result
   *   inside the banner. If Android still refuses without a dialog
   *   (canAskAgain flips to false), say so and point to settings.
   */
  async function allowNotifications() {
    if (permissionBusy) return;
    setPermissionBusy(true);
    setPermissionFeedback('⏳ Vérification de l’autorisation…');
    try {
      // Re-read the live status: never trust a stale banner state.
      const current = await getNotificationPermission();
      setNotificationPermission(current);
      wasDeniedRef.current = !current.granted;
      if (current.granted) {
        setPermissionFeedback(null);
        setFeedback('✅ Notifications déjà autorisées. Teste avec le lien ci-dessous.');
        return;
      }
      if (!current.canAskAgain || current.status === 'unknown') {
        setPermissionFeedback(
          '🔕 Android ne montrera plus la fenêtre de demande. Ouverture des réglages : active Notifications → « Autoriser les notifications », puis reviens ici.',
        );
        await Linking.openSettings().catch(() => {
          setPermissionFeedback(
            '⚠️ Impossible d’ouvrir les réglages automatiquement. À la main : Paramètres → Applications → Expo Go → Notifications → Autoriser.',
          );
        });
        return;
      }
      setPermissionFeedback('⏳ Fenêtre Android : choisis « Autoriser »…');
      const permission = await requestNotificationPermission();
      setNotificationPermission(permission);
      wasDeniedRef.current = !permission.granted;
      if (permission.granted) {
        setPermissionFeedback(null);
        setFeedback('✅ Notifications autorisées. Teste avec le lien ci-dessous.');
      } else if (!permission.canAskAgain) {
        setPermissionFeedback(
          '🔕 Refusé définitivement : Android ne redemandera plus. Appuie sur « Ouvrir les réglages pour autoriser » ci-dessous.',
        );
      } else {
        setPermissionFeedback(
          '🔕 Toujours refusées. Réessaie et choisis « Autoriser », ou passe par les réglages ci-dessous.',
        );
      }
    } catch {
      setPermissionFeedback(
        '⚠️ Erreur pendant la demande. Passe par les réglages : Paramètres → Applications → Expo Go → Notifications → Autoriser.',
      );
    } finally {
      setPermissionBusy(false);
    }
  }

  const header = (
    <View>
      <View style={styles.hero}>
        <Text style={styles.heroTitle}>Famille 🏠</Text>
        <Text style={styles.heroSubtitle}>Qui doit faire quoi, sans rien oublier.</Text>
        <Text style={styles.heroCount}>
          {remaining === 0
            ? 'Rien en attente, tout est fait 🎉'
            : `${remaining} tâche${remaining > 1 ? 's' : ''} à faire`}
        </Text>
      </View>

      {notificationPermission && !notificationPermission.granted ? (
        <View style={styles.permissionCard}>
          <Text style={styles.permissionTitle}>🔕 Notifications refusées</Text>
          <Text style={styles.permissionText}>
            Sans autorisation, les rappels ne peuvent pas arriver sur ce téléphone.
            {notificationPermission.canAskAgain
              ? ' Appuie sur le bouton et choisis « Autoriser ».'
              : ' Android ne redemandera plus tout seul : il faut les autoriser dans les réglages.'}
          </Text>
          <Text style={styles.permissionSteps}>
            Paramètres → Applications → Expo Go → Notifications → Autoriser
          </Text>
          {permissionFeedback ? (
            <Text style={styles.permissionFeedback}>{permissionFeedback}</Text>
          ) : null}
          <View style={styles.permissionButtons}>
            <Pressable
              style={({ pressed }) => [
                styles.permissionPrimary,
                (pressed || permissionBusy) && styles.pressed,
              ]}
              onPress={allowNotifications}
              disabled={permissionBusy}
            >
              {permissionBusy ? (
                <View style={styles.permissionBusyRow}>
                  <ActivityIndicator color="#fff" size="small" />
                  <Text style={styles.permissionPrimaryText}>Un instant…</Text>
                </View>
              ) : (
                <Text style={styles.permissionPrimaryText}>
                  {notificationPermission.canAskAgain
                    ? 'Autoriser les notifications'
                    : 'Ouvrir les réglages pour autoriser'}
                </Text>
              )}
            </Pressable>
            {notificationPermission.canAskAgain ? (
              <Pressable
                style={({ pressed }) => [styles.permissionSecondary, pressed && styles.pressed]}
                onPress={openNotificationSettings}
                disabled={permissionBusy}
              >
                <Text style={styles.permissionSecondaryText}>Ouvrir les réglages</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Nouvelle tâche</Text>
        <TextInput
          style={styles.input}
          placeholder="Ex. Devoirs de géométrie, rendez-vous médecin…"
          placeholderTextColor="#94a3b8"
          value={title}
          onChangeText={(v) => {
            setTitle(v);
            setError(null);
          }}
          returnKeyType="done"
          onSubmitEditing={addTask}
        />

        <Text style={styles.label}>Pour qui ? <Text style={styles.labelHint}>(plusieurs choix possibles)</Text></Text>
        <View style={styles.chips}>
          <Pressable
            onPress={() => setSelectedMemberIds(allSelected ? [] : members.map((m) => m.id))}
            style={({ pressed }) => [
              styles.chip,
              styles.chipAll,
              allSelected && styles.chipAllSelected,
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.chipText, allSelected && styles.chipTextActive]}>
              {allSelected ? '✓ ' : ''}👨‍👩‍👧‍👦 Toute la famille
            </Text>
          </Pressable>
          {members.map((m) => {
            const active = selectedMemberIds.includes(m.id);
            return (
              <Pressable
                key={m.id}
                onPress={() => toggleMember(m.id)}
                style={({ pressed }) => [
                  styles.chip,
                  { borderColor: m.color },
                  active && { backgroundColor: m.color },
                  pressed && styles.pressed,
                ]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {active ? '✓ ' : ''}
                  {m.name}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.row}>
          <TextInput
            style={[styles.input, styles.flex]}
            placeholder="Ajouter un membre (prénom)"
            placeholderTextColor="#94a3b8"
            value={newMemberName}
            onChangeText={setNewMemberName}
            returnKeyType="done"
            onSubmitEditing={addMember}
          />
          <Pressable style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]} onPress={addMember}>
            <Text style={styles.secondaryButtonText}>+ Membre</Text>
          </Pressable>
        </View>

        <Text style={styles.label}>Quand ?</Text>
        <View style={styles.row}>
          <Pressable style={({ pressed }) => [styles.pickerButton, styles.flex, pressed && styles.pressed]} onPress={() => setPicker('date')}>
            <Text style={styles.pickerEmoji}>📅</Text>
            <Text style={styles.pickerText}>
              {dueAt.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })}
            </Text>
          </Pressable>
          <Pressable style={({ pressed }) => [styles.pickerButton, styles.flex, pressed && styles.pressed]} onPress={() => setPicker('time')}>
            <Text style={styles.pickerEmoji}>🕗</Text>
            <Text style={styles.pickerText}>
              {dueAt.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
            </Text>
          </Pressable>
        </View>
        {picker && (
          <DateTimePicker
            value={dueAt}
            mode={picker}
            is24Hour
            onChange={(_, selected) => {
              if (Platform.OS !== 'ios') setPicker(null);
              if (selected) setDueAt(selected);
            }}
          />
        )}
        {picker && Platform.OS === 'ios' && (
          <Pressable style={styles.secondaryButton} onPress={() => setPicker(null)}>
            <Text style={styles.secondaryButtonText}>OK</Text>
          </Pressable>
        )}

        <Text style={styles.label}>Rappels <Text style={styles.labelHint}>(coche-en plusieurs si tu veux)</Text></Text>
        <View style={styles.reminderList}>
          {REMINDER_ORDER.map((key) => {
            const active = reminders.includes(key);
            return (
              <Pressable
                key={key}
                onPress={() => toggleReminder(key)}
                style={({ pressed }) => [
                  styles.reminderRow,
                  active && styles.reminderRowActive,
                  pressed && styles.pressed,
                ]}
              >
                <View style={[styles.reminderCheck, active && styles.reminderCheckActive]}>
                  <Text style={styles.reminderCheckText}>{active ? '✓' : ''}</Text>
                </View>
                <Text style={[styles.reminderText, active && styles.reminderTextActive]}>
                  🔔 {REMINDER_LABELS[key]}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {error ? <Text style={styles.error}>{error}</Text> : null}
        {feedback ? <Text style={styles.feedback}>{feedback}</Text> : null}

        <Pressable
          style={({ pressed }) => [styles.primaryButton, pressed && styles.primaryButtonPressed]}
          onPress={addTask}
          disabled={adding}
        >
          <Text style={styles.primaryButtonText}>{adding ? 'Ajout…' : '➕ Ajouter la tâche'}</Text>
        </Pressable>

        <Pressable
          onPress={testNotification}
          hitSlop={8}
          style={styles.testLink}
          disabled={testingNotification}
        >
          <Text style={styles.testLinkText}>
            {testingNotification
              ? '⏳ Programmation du test…'
              : '🔔 Tester les notifications (tout de suite + dans 10 secondes)'}
          </Text>
        </Pressable>
      </View>

      <Text style={styles.sectionTitle}>Les tâches</Text>
      <View style={styles.chips}>
        <Pressable
          onPress={() => setFilterMemberId(null)}
          style={({ pressed }) => [
            styles.chip,
            !filterMemberId && styles.chipFilterActive,
            pressed && styles.pressed,
          ]}
        >
          <Text style={[styles.chipText, !filterMemberId && styles.chipTextActive]}>Toute la famille</Text>
        </Pressable>
        {members.map((m) => (
          <Pressable
            key={m.id}
            onPress={() => setFilterMemberId(filterMemberId === m.id ? null : m.id)}
            style={({ pressed }) => [
              styles.chip,
              { borderColor: m.color },
              filterMemberId === m.id && { backgroundColor: m.color },
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.chipText, filterMemberId === m.id && styles.chipTextActive]}>{m.name}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar style="light" />
      <FlatList
        ref={listRef}
        data={visibleTasks}
        keyExtractor={(t) => t.id}
        ListHeaderComponent={header}
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <Text style={styles.empty}>
            {loaded ? 'Rien à faire pour le moment. Tranquille 😎' : 'Chargement…'}
          </Text>
        }
        renderItem={({ item }) => {
          const taskMembers = item.memberIds
            .map((id) => memberById.get(id))
            .filter((m): m is Member => Boolean(m));
          const everyone = members.length > 0 && item.memberIds.length === members.length;
          return (
            <View style={[styles.task, item.done && styles.taskDone]}>
              <Pressable
                style={[styles.checkbox, item.done && styles.checkboxDone]}
                onPress={() => toggleDone(item)}
                hitSlop={6}
              >
                <Text style={styles.checkboxText}>{item.done ? '✓' : ''}</Text>
              </Pressable>
              <View style={styles.flex}>
                <Text style={[styles.taskTitle, item.done && styles.taskTitleDone]}>{item.title}</Text>
                <View style={styles.taskMembers}>
                  <View style={styles.avatarStack}>
                    {taskMembers.slice(0, 4).map((m, i) => (
                      <View key={m.id} style={i > 0 ? styles.avatarOverlap : undefined}>
                        <Avatar member={m} size={26} />
                      </View>
                    ))}
                  </View>
                  <Text style={styles.taskNames}>
                    {everyone ? 'Toute la famille' : taskMembers.map((m) => m.name).join(', ') || '?'}
                  </Text>
                </View>
                <Text style={styles.taskMeta}>🗓️ {dayLabel(item.dueAt)}</Text>
                {item.reminders.length > 0 && !item.done ? (
                  <Text style={styles.taskMeta}>
                    🔔 {item.reminders.map((r) => REMINDER_SHORT_LABELS[r]).join(' · ')}
                  </Text>
                ) : null}
              </View>
              <Pressable onPress={() => deleteTask(item)} hitSlop={10} style={styles.deleteButton}>
                <Text style={styles.delete}>🗑️</Text>
              </Pressable>
            </View>
          );
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#eef2ff' },
  listContent: { paddingHorizontal: 16, paddingBottom: 32 },
  hero: {
    backgroundColor: '#4338ca',
    borderRadius: 24,
    padding: 20,
    marginTop: 12,
    marginBottom: 14,
  },
  heroTitle: { color: '#fff', fontSize: 30, fontWeight: '900' },
  heroSubtitle: { color: '#c7d2fe', fontSize: 15, marginTop: 4 },
  heroCount: { color: '#fff', fontWeight: '700', marginTop: 12, fontSize: 15 },
  permissionCard: {
    backgroundColor: '#fff7ed',
    borderWidth: 1.5,
    borderColor: '#fdba74',
    borderRadius: 20,
    padding: 16,
    marginBottom: 14,
  },
  permissionTitle: { fontSize: 17, fontWeight: '900', color: '#9a3412' },
  permissionText: { color: '#7c2d12', marginTop: 6, lineHeight: 21 },
  permissionSteps: { color: '#9a3412', fontWeight: '800', marginTop: 8 },
  permissionFeedback: {
    color: '#7c2d12',
    fontWeight: '700',
    lineHeight: 21,
    marginTop: 10,
    backgroundColor: '#ffedd5',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  permissionBusyRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  permissionButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 },
  permissionPrimary: {
    backgroundColor: '#ea580c',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  permissionPrimaryText: { color: '#fff', fontWeight: '900' },
  permissionSecondary: {
    backgroundColor: '#fff',
    borderWidth: 1.5,
    borderColor: '#ea580c',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  permissionSecondaryText: { color: '#c2410c', fontWeight: '900' },
  card: {
    backgroundColor: '#fff',
    borderRadius: 24,
    padding: 18,
    marginBottom: 18,
    shadowColor: '#312e81',
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  cardTitle: { fontSize: 19, fontWeight: '800', color: '#1e293b', marginBottom: 12 },
  label: { fontWeight: '800', color: '#334155', marginTop: 18, marginBottom: 8, fontSize: 15 },
  labelHint: { fontWeight: '500', color: '#94a3b8', fontSize: 13 },
  input: {
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: '#f8fafc',
    fontSize: 16,
    color: '#0f172a',
  },
  row: { flexDirection: 'row', gap: 10, marginTop: 10, alignItems: 'stretch' },
  flex: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: '#fff',
  },
  chipAll: { borderColor: '#4338ca', backgroundColor: '#eef2ff' },
  chipAllSelected: { backgroundColor: '#4338ca', borderColor: '#4338ca' },
  chipFilterActive: { backgroundColor: '#0f172a', borderColor: '#0f172a' },
  chipText: { fontWeight: '700', color: '#334155', fontSize: 14 },
  chipTextActive: { color: '#fff' },
  pressed: { opacity: 0.75 },
  secondaryButton: {
    borderRadius: 14,
    paddingHorizontal: 14,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#e0e7ff',
  },
  secondaryButtonText: { fontWeight: '800', color: '#4338ca' },
  pickerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    borderRadius: 14,
    paddingVertical: 13,
    backgroundColor: '#f8fafc',
  },
  pickerEmoji: { fontSize: 17 },
  pickerText: { fontWeight: '700', color: '#1e293b', fontSize: 15, textTransform: 'capitalize' },
  reminderList: { gap: 8 },
  reminderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: '#f8fafc',
  },
  reminderRowActive: { borderColor: '#4338ca', backgroundColor: '#eef2ff' },
  reminderCheck: {
    width: 26,
    height: 26,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#cbd5e1',
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  reminderCheckActive: { backgroundColor: '#4338ca', borderColor: '#4338ca' },
  reminderCheckText: { color: '#fff', fontWeight: '900', fontSize: 15 },
  reminderText: { fontWeight: '600', color: '#64748b', fontSize: 15 },
  reminderTextActive: { color: '#312e81', fontWeight: '800' },
  error: { color: '#dc2626', fontWeight: '700', marginTop: 14 },
  feedback: { color: '#047857', fontWeight: '700', marginTop: 14 },
  primaryButton: {
    backgroundColor: '#4338ca',
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 18,
    shadowColor: '#4338ca',
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 5,
  },
  primaryButtonPressed: { backgroundColor: '#3730a3', transform: [{ scale: 0.99 }] },
  primaryButtonText: { color: '#fff', fontWeight: '900', fontSize: 17 },
  testLink: { alignItems: 'center', marginTop: 14, paddingVertical: 4 },
  testLinkText: { color: '#6366f1', fontWeight: '700', textDecorationLine: 'underline' },
  sectionTitle: { fontSize: 19, fontWeight: '800', color: '#1e293b', marginBottom: 10 },
  empty: { textAlign: 'center', color: '#64748b', marginTop: 28, fontSize: 15 },
  task: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 14,
    marginTop: 10,
    shadowColor: '#312e81',
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  taskDone: { opacity: 0.55 },
  checkbox: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2.5,
    borderColor: '#4338ca',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  checkboxDone: { backgroundColor: '#059669', borderColor: '#059669' },
  checkboxText: { color: '#fff', fontWeight: '900', fontSize: 18 },
  taskTitle: { fontSize: 17, fontWeight: '800', color: '#0f172a' },
  taskTitleDone: { textDecorationLine: 'line-through', color: '#64748b' },
  taskMembers: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  avatarStack: { flexDirection: 'row' },
  avatarOverlap: { marginLeft: -8 },
  taskNames: { fontWeight: '700', color: '#334155', flexShrink: 1 },
  taskMeta: { color: '#64748b', marginTop: 5, fontSize: 14 },
  deleteButton: { padding: 2 },
  delete: { fontSize: 17 },
});
