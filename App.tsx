import DateTimePicker from '@react-native-community/datetimepicker';
import { StatusBar } from 'expo-status-bar';
import * as Notifications from 'expo-notifications';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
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
import {
  loadActiveMemberId,
  loadMembers,
  loadTasks,
  saveActiveMemberId,
  saveMembers,
  saveTasks,
} from './src/storage';
import {
  REMINDER_LABELS,
  REMINDER_ORDER,
  REMINDER_SHORT_LABELS,
  ROLE_LABELS,
  type Member,
  type MemberRole,
  type ReminderChoice,
  type Task,
} from './src/types';
import { isVoiceAvailable, startDictation, type VoiceSession } from './src/voice';

/* ------------------------------------------------------------------ */
/* Design tokens — calm, warm, readable. No purple gradients.          */
/* ------------------------------------------------------------------ */
const C = {
  bg: '#faf8f5',
  surface: '#ffffff',
  ink: '#1c1917',
  inkSoft: '#44403c',
  muted: '#78716c',
  faint: '#a8a29e',
  line: '#e7e2da',
  accent: '#0f766e',
  accentDark: '#115e59',
  accentSoft: '#e6f4f1',
  danger: '#b91c1c',
  dangerSoft: '#fef2f2',
  warnBg: '#fff7ed',
  warnLine: '#fed7aa',
  warnInk: '#9a3412',
  ok: '#047857',
  okSoft: '#ecfdf5',
};
const MEMBER_COLORS = ['#0f766e', '#be185d', '#b45309', '#1d4ed8', '#7c3aed', '#0891b2', '#dc2626', '#4d7c0f'];
const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

type Tab = 'taches' | 'ajouter' | 'famille';

function dayLabel(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const tomorrow = new Date(today.getTime() + 86400000);
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  const time = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  if (same(d, today)) return `Aujourd’hui · ${time}`;
  if (same(d, tomorrow)) return `Demain · ${time}`;
  const label = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  return `${label.charAt(0).toUpperCase()}${label.slice(1)} · ${time}`;
}

function Avatar({ member, size = 36 }: { member: Member; size?: number }) {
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
      <Text style={{ color: '#fff', fontWeight: '700', fontSize: size * 0.42 }}>
        {member.name.trim().charAt(0).toUpperCase() || '?'}
      </Text>
    </View>
  );
}

function RoleBadge({ role }: { role: MemberRole }) {
  const admin = role === 'admin';
  return (
    <View style={[styles.roleBadge, admin ? styles.roleBadgeAdmin : styles.roleBadgeNormal]}>
      <Text style={[styles.roleBadgeText, admin && styles.roleBadgeTextAdmin]}>
        {admin ? '★ Admin' : 'Normal'}
      </Text>
    </View>
  );
}

export default function App() {
  const [tab, setTab] = useState<Tab>('taches');
  const [members, setMembers] = useState<Member[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [activeMemberId, setActiveMemberId] = useState<string | null>(null);
  const [filterMemberId, setFilterMemberId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  // Add-task form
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
  const [adding, setAdding] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Voice
  const [listening, setListening] = useState(false);
  const [voiceMessage, setVoiceMessage] = useState<string | null>(null);
  const voiceSessionRef = useRef<VoiceSession | null>(null);
  const voiceAvailable = useMemo(() => isVoiceAvailable(), []);

  // Family management
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberRole, setNewMemberRole] = useState<MemberRole>('normal');
  const [familyMessage, setFamilyMessage] = useState<string | null>(null);

  // Notifications permission
  const [notificationPermission, setNotificationPermission] =
    useState<NotificationPermissionState | null>(null);
  const [permissionFeedback, setPermissionFeedback] = useState<string | null>(null);
  const [permissionBusy, setPermissionBusy] = useState(false);
  const [testingNotification, setTestingNotification] = useState(false);
  const wasDeniedRef = useRef(false);

  useEffect(() => {
    (async () => {
      const [m, t, activeId] = await Promise.all([
        loadMembers(),
        loadTasks(),
        loadActiveMemberId(),
      ]);
      setMembers(m);
      setTasks(t);
      const active = m.find((member) => member.id === activeId) ?? m[0];
      setActiveMemberId(active?.id ?? null);
      setSelectedMemberIds(active ? [active.id] : []);
      setLoaded(true);
      const permission = await getNotificationPermission();
      wasDeniedRef.current = !permission.granted;
      setNotificationPermission(permission);
    })();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        getNotificationPermission()
          .then((permission) => {
            setNotificationPermission(permission);
            if (permission.granted && wasDeniedRef.current) {
              setPermissionFeedback(null);
              setFeedback('✅ Notifications autorisées. Tu peux les tester dans l’onglet Famille.');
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
    const received = Notifications.addNotificationReceivedListener((notification) => {
      setFeedback(
        `📩 Notification reçue à l’instant : « ${notification.request.content.title ?? ''} » — ça marche !`,
      );
    });
    return () => {
      subscription.remove();
      received.remove();
      voiceSessionRef.current?.stop();
    };
  }, []);

  const memberById = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const activeMember = activeMemberId ? memberById.get(activeMemberId) : undefined;
  const isAdmin = activeMember?.role === 'admin';
  const adminCount = members.filter((m) => m.role === 'admin').length;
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

  async function persistMembers(next: Member[]) {
    setMembers(next);
    await saveMembers(next).catch(() => undefined);
  }

  async function switchProfile(member: Member) {
    setActiveMemberId(member.id);
    setFamilyMessage(
      member.role === 'admin'
        ? `👋 C’est ${member.name} qui utilise l’appli (Admin : suppression et gestion de la famille autorisées).`
        : `👋 C’est ${member.name} qui utilise l’appli (Normal : cocher les tâches, pas de suppression).`,
    );
    await saveActiveMemberId(member.id).catch(() => undefined);
  }

  /* ------------------------------ tasks ------------------------------ */

  function toggleMember(id: string) {
    setFormError(null);
    setSelectedMemberIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  function toggleReminder(choice: ReminderChoice) {
    setReminders((prev) =>
      prev.includes(choice) ? prev.filter((x) => x !== choice) : [...prev, choice],
    );
  }

  async function addTask() {
    if (adding) return;
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setFormError('Écris d’abord ce qu’il faut faire, par exemple « Devoirs de géométrie ».');
      return;
    }
    if (selectedMemberIds.length === 0) {
      setFormError('Choisis pour qui c’est : une personne, plusieurs, ou toute la famille.');
      return;
    }
    setAdding(true);
    setFormError(null);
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
        `✅ Tâche ajoutée pour ${names}. 🔕 Rappels non programmés : les notifications sont refusées (voir l’encadré dans l’onglet Tâches).`,
      );
    } else if (task.reminders.length > 0 && scheduled.errors.length > 0) {
      setFeedback(
        `✅ Tâche ajoutée pour ${names}. ⚠️ Rappels non programmés, erreur : ${scheduled.errors.join(' · ')}`,
      );
    } else if (task.reminders.length > 0) {
      setFeedback(
        `✅ Tâche ajoutée pour ${names}. Rappels non programmés : l’heure du rappel est déjà passée.`,
      );
    } else {
      setFeedback(`✅ Tâche ajoutée pour ${names}.`);
    }
    if (scheduled.ids.length > 0 && scheduled.errors.length > 0) {
      setFeedback(
        (prev) => `${prev ?? ''} ⚠️ Certains rappels ont échoué : ${scheduled.errors.join(' · ')}`,
      );
    }
    setAdding(false);
    setTab('taches');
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
        tasks.map((t) => (t.id === task.id ? { ...reopened, notificationIds: scheduled.ids } : t)),
      );
    }
  }

  function confirmDeleteTask(task: Task) {
    if (!isAdmin) return; // button is hidden for normal users; belt and braces
    Alert.alert('Supprimer cette tâche ?', `« ${task.title} » sera supprimée définitivement.`, [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Supprimer',
        style: 'destructive',
        onPress: async () => {
          await cancelTaskReminders(task);
          await persistTasks(tasks.filter((t) => t.id !== task.id));
          setFeedback('🗑️ Tâche supprimée.');
        },
      },
    ]);
  }

  /* ------------------------------ voice ------------------------------ */

  async function toggleDictation() {
    if (listening) {
      voiceSessionRef.current?.stop();
      return;
    }
    setVoiceMessage(null);
    setFormError(null);
    const session = await startDictation({
      onTranscript: (text) => {
        setTitle(text.charAt(0).toUpperCase() + text.slice(1));
        setVoiceMessage('🎙️ Je t’écoute… appuie sur le micro pour arrêter, puis vérifie le texte.');
      },
      onEnd: () => {
        setListening(false);
        voiceSessionRef.current = null;
      },
      onError: (message) => {
        setVoiceMessage(message);
        setListening(false);
        voiceSessionRef.current = null;
      },
    });
    if (session) {
      voiceSessionRef.current = session;
      setListening(true);
      setVoiceMessage('🎙️ Je t’écoute… dis la tâche, par exemple « Devoirs de maths pour Ella ».');
    }
  }

  /* ----------------------------- family ------------------------------ */

  async function addMember() {
    if (!isAdmin) {
      setFamilyMessage('🔒 Seuls les admins peuvent ajouter un membre. Demande à Papa ou Maman.');
      return;
    }
    const name = newMemberName.trim();
    if (!name) {
      setFamilyMessage('Écris le prénom du membre à ajouter.');
      return;
    }
    const member: Member = {
      id: uid(),
      name,
      color: MEMBER_COLORS[members.length % MEMBER_COLORS.length],
      role: newMemberRole,
    };
    await persistMembers([...members, member]);
    setNewMemberName('');
    setNewMemberRole('normal');
    setFamilyMessage(
      `✅ ${name} ajouté(e) à la famille (${ROLE_LABELS[member.role]}).`,
    );
  }

  async function changeRole(member: Member, role: MemberRole) {
    if (!isAdmin || member.role === role) return;
    if (member.role === 'admin' && role === 'normal' && adminCount <= 1) {
      setFamilyMessage(
        '⚠️ Impossible : il doit rester au moins un admin, sinon plus personne ne peut gérer la famille.',
      );
      return;
    }
    await persistMembers(members.map((m) => (m.id === member.id ? { ...m, role } : m)));
    setFamilyMessage(
      role === 'admin'
        ? `★ ${member.name} est maintenant Admin : suppression des tâches et gestion de la famille autorisées.`
        : `${member.name} est maintenant Normal : il/elle peut cocher ses tâches, mais pas les supprimer.`,
    );
  }

  function confirmDeleteMember(member: Member) {
    if (!isAdmin) return;
    if (member.role === 'admin' && adminCount <= 1) {
      setFamilyMessage('⚠️ Impossible de supprimer le dernier admin.');
      return;
    }
    Alert.alert(
      `Retirer ${member.name} de la famille ?`,
      'Ses tâches restent dans la liste, mais il/elle ne sera plus proposé(e) pour les nouvelles.',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Retirer',
          style: 'destructive',
          onPress: async () => {
            const next = members.filter((m) => m.id !== member.id);
            await persistMembers(next);
            setSelectedMemberIds((prev) => prev.filter((id) => id !== member.id));
            if (filterMemberId === member.id) setFilterMemberId(null);
            if (activeMemberId === member.id && next[0]) {
              setActiveMemberId(next[0].id);
              await saveActiveMemberId(next[0].id).catch(() => undefined);
            }
            setFamilyMessage(`🗑️ ${member.name} retiré(e) de la famille.`);
          },
        },
      ],
    );
  }

  /* --------------------------- notifications -------------------------- */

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

  async function allowNotifications() {
    if (permissionBusy) return;
    setPermissionBusy(true);
    setPermissionFeedback('⏳ Vérification de l’autorisation…');
    try {
      const current = await getNotificationPermission();
      setNotificationPermission(current);
      wasDeniedRef.current = !current.granted;
      if (current.granted) {
        setPermissionFeedback(null);
        setFeedback('✅ Notifications déjà autorisées. Teste-les dans l’onglet Famille.');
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
        setFeedback('✅ Notifications autorisées. Teste-les dans l’onglet Famille.');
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

  /* ------------------------------ screens ----------------------------- */

  const permissionBanner =
    notificationPermission && !notificationPermission.granted ? (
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
              <View style={styles.busyRow}>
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
    ) : null;

  const tasksScreen = (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <View style={styles.headerRow}>
        <View style={styles.flex}>
          <Text style={styles.screenTitle}>Qui fait quoi</Text>
          <Text style={styles.screenSubtitle}>
            {remaining === 0
              ? 'Rien en attente, tout est fait 🎉'
              : `${remaining} tâche${remaining > 1 ? 's' : ''} à faire dans la famille`}
          </Text>
        </View>
        {activeMember ? (
          <Pressable
            style={({ pressed }) => [styles.profilePill, pressed && styles.pressed]}
            onPress={() => setTab('famille')}
          >
            <Avatar member={activeMember} size={30} />
            <View>
              <Text style={styles.profilePillName}>{activeMember.name}</Text>
              <Text style={styles.profilePillRole}>{ROLE_LABELS[activeMember.role]}</Text>
            </View>
          </Pressable>
        ) : null}
      </View>

      {permissionBanner}
      {feedback ? <Text style={styles.feedbackBanner}>{feedback}</Text> : null}
      {activeMember && !isAdmin ? (
        <Text style={styles.infoBanner}>
          🔒 Tu es en mode Normal : tu peux cocher tes tâches « fait ». Seuls les admins
          (Papa, Maman) peuvent supprimer une tâche.
        </Text>
      ) : null}

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterRow}
      >
        <Pressable
          onPress={() => setFilterMemberId(null)}
          style={({ pressed }) => [
            styles.filterChip,
            !filterMemberId && styles.filterChipActive,
            pressed && styles.pressed,
          ]}
        >
          <Text style={[styles.filterChipText, !filterMemberId && styles.filterChipTextActive]}>
            Toute la famille
          </Text>
        </Pressable>
        {members.map((m) => {
          const active = filterMemberId === m.id;
          return (
            <Pressable
              key={m.id}
              onPress={() => setFilterMemberId(active ? null : m.id)}
              style={({ pressed }) => [
                styles.filterChip,
                active && { backgroundColor: m.color, borderColor: m.color },
                pressed && styles.pressed,
              ]}
            >
              <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                {m.name}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {!loaded ? (
        <Text style={styles.emptyText}>Chargement…</Text>
      ) : visibleTasks.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyEmoji}>🌿</Text>
          <Text style={styles.emptyTitle}>Rien à faire pour le moment</Text>
          <Text style={styles.emptyText}>
            Tranquille 😎 Ajoute une tâche avec le bouton + en bas quand il y en aura une.
          </Text>
        </View>
      ) : (
        visibleTasks.map((item) => {
          const taskMembers = item.memberIds
            .map((id) => memberById.get(id))
            .filter((m): m is Member => Boolean(m));
          const everyone = members.length > 0 && item.memberIds.length === members.length;
          return (
            <View key={item.id} style={[styles.taskCard, item.done && styles.taskCardDone]}>
              <Pressable
                style={[styles.checkCircle, item.done && styles.checkCircleDone]}
                onPress={() => toggleDone(item)}
                hitSlop={8}
                accessibilityLabel={item.done ? 'Rouvrir la tâche' : 'Marquer comme fait'}
              >
                <Text style={styles.checkCircleText}>{item.done ? '✓' : ''}</Text>
              </Pressable>
              <View style={styles.flex}>
                <Text style={[styles.taskTitle, item.done && styles.taskTitleDone]}>
                  {item.title}
                </Text>
                <View style={styles.taskMembersRow}>
                  <View style={styles.avatarStack}>
                    {taskMembers.slice(0, 4).map((m, i) => (
                      <View key={m.id} style={i > 0 ? styles.avatarOverlap : undefined}>
                        <Avatar member={m} size={24} />
                      </View>
                    ))}
                  </View>
                  <Text style={styles.taskNames}>
                    {everyone
                      ? 'Toute la famille'
                      : taskMembers.map((m) => m.name).join(', ') || '?'}
                  </Text>
                </View>
                <Text style={styles.taskMeta}>🗓️ {dayLabel(item.dueAt)}</Text>
                {item.reminders.length > 0 && !item.done ? (
                  <View style={styles.reminderPills}>
                    {item.reminders.map((r) => (
                      <View key={r} style={styles.reminderPill}>
                        <Text style={styles.reminderPillText}>🔔 {REMINDER_SHORT_LABELS[r]}</Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
              {isAdmin ? (
                <Pressable
                  onPress={() => confirmDeleteTask(item)}
                  hitSlop={10}
                  style={({ pressed }) => [styles.deleteButton, pressed && styles.pressed]}
                  accessibilityLabel="Supprimer la tâche"
                >
                  <Text style={styles.deleteIcon}>🗑️</Text>
                </Pressable>
              ) : null}
            </View>
          );
        })
      )}
    </ScrollView>
  );

  const addScreen = (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        <Text style={styles.screenTitle}>Nouvelle tâche</Text>
        <Text style={styles.screenSubtitle}>Qui doit faire quoi, et quand on le rappelle.</Text>

        <Text style={styles.sectionLabel}>Qu’est-ce qu’il faut faire ?</Text>
        <View style={styles.titleRow}>
          <TextInput
            style={[styles.input, styles.flex]}
            placeholder="Ex. Devoirs de géométrie…"
            placeholderTextColor={C.faint}
            value={title}
            onChangeText={(v) => {
              setTitle(v);
              setFormError(null);
            }}
            returnKeyType="done"
            onSubmitEditing={addTask}
          />
          <Pressable
            style={({ pressed }) => [
              styles.micButton,
              listening && styles.micButtonListening,
              pressed && styles.pressed,
            ]}
            onPress={toggleDictation}
            accessibilityLabel={listening ? 'Arrêter la dictée' : 'Dicter la tâche à la voix'}
          >
            <Text style={styles.micIcon}>{listening ? '⏹️' : '🎙️'}</Text>
          </Pressable>
        </View>
        <Text style={styles.voiceHint}>
          {voiceAvailable
            ? 'Appuie sur le micro et dicte la tâche, comme une note vocale.'
            : '🎙️ Dictée vocale : elle marchera dans l’appli installée. Dans Expo Go, utilise le micro de ton clavier.'}
        </Text>
        {voiceMessage ? <Text style={styles.voiceMessage}>{voiceMessage}</Text> : null}

        <Text style={styles.sectionLabel}>
          Pour qui ? <Text style={styles.sectionHint}>plusieurs choix possibles</Text>
        </Text>
        <View style={styles.chipsWrap}>
          <Pressable
            onPress={() => setSelectedMemberIds(allSelected ? [] : members.map((m) => m.id))}
            style={({ pressed }) => [
              styles.memberChip,
              allSelected && styles.memberChipAllActive,
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.memberChipText, allSelected && styles.memberChipTextActive]}>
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
                  styles.memberChip,
                  { borderColor: m.color },
                  active && { backgroundColor: m.color },
                  pressed && styles.pressed,
                ]}
              >
                <Text style={[styles.memberChipText, active && styles.memberChipTextActive]}>
                  {active ? '✓ ' : ''}
                  {m.name}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.sectionLabel}>Quand ?</Text>
        <View style={styles.rowGap}>
          <Pressable
            style={({ pressed }) => [styles.pickerButton, styles.flex, pressed && styles.pressed]}
            onPress={() => setPicker('date')}
          >
            <Text style={styles.pickerText}>
              📅{' '}
              {dueAt.toLocaleDateString('fr-FR', {
                weekday: 'short',
                day: 'numeric',
                month: 'short',
              })}
            </Text>
          </Pressable>
          <Pressable
            style={({ pressed }) => [styles.pickerButton, styles.flex, pressed && styles.pressed]}
            onPress={() => setPicker('time')}
          >
            <Text style={styles.pickerText}>
              🕗 {dueAt.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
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

        <Text style={styles.sectionLabel}>
          Rappels <Text style={styles.sectionHint}>coche-en plusieurs si tu veux</Text>
        </Text>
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

        {formError ? <Text style={styles.errorText}>{formError}</Text> : null}
        {feedback ? <Text style={styles.feedbackBanner}>{feedback}</Text> : null}

        <Pressable
          style={({ pressed }) => [styles.primaryButton, pressed && styles.primaryButtonPressed]}
          onPress={addTask}
          disabled={adding}
        >
          <Text style={styles.primaryButtonText}>
            {adding ? 'Ajout…' : 'Ajouter la tâche'}
          </Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );

  const familyScreen = (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <Text style={styles.screenTitle}>La famille</Text>
      <Text style={styles.screenSubtitle}>
        Qui utilise l’appli, et qui a le droit de quoi.
      </Text>

      {familyMessage ? <Text style={styles.feedbackBanner}>{familyMessage}</Text> : null}
      {feedback ? <Text style={styles.feedbackBanner}>{feedback}</Text> : null}

      <Text style={styles.sectionLabel}>Qui utilise l’appli sur ce téléphone ?</Text>
      <View style={styles.card}>
        {members.map((m, index) => {
          const isActive = m.id === activeMemberId;
          return (
            <View key={m.id}>
              {index > 0 ? <View style={styles.divider} /> : null}
              <View style={styles.memberRow}>
                <Pressable
                  style={({ pressed }) => [styles.memberMain, pressed && styles.pressed]}
                  onPress={() => switchProfile(m)}
                >
                  <Avatar member={m} size={42} />
                  <View style={styles.flex}>
                    <Text style={styles.memberName}>
                      {m.name}
                      {isActive ? '  ·  c’est moi' : ''}
                    </Text>
                    <Text style={styles.memberSub}>
                      {m.role === 'admin'
                        ? 'Peut supprimer et gérer la famille'
                        : 'Peut cocher ses tâches'}
                    </Text>
                  </View>
                  <View style={[styles.radio, isActive && styles.radioActive]}>
                    {isActive ? <View style={styles.radioDot} /> : null}
                  </View>
                </Pressable>
              </View>
              <View style={styles.memberActions}>
                <RoleBadge role={m.role} />
                {isAdmin ? (
                  <>
                    <View style={styles.segmented}>
                      {(['admin', 'normal'] as MemberRole[]).map((role) => (
                        <Pressable
                          key={role}
                          onPress={() => changeRole(m, role)}
                          style={({ pressed }) => [
                            styles.segment,
                            m.role === role && styles.segmentActive,
                            pressed && styles.pressed,
                          ]}
                        >
                          <Text
                            style={[
                              styles.segmentText,
                              m.role === role && styles.segmentTextActive,
                            ]}
                          >
                            {ROLE_LABELS[role]}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                    <Pressable
                      onPress={() => confirmDeleteMember(m)}
                      hitSlop={8}
                      style={({ pressed }) => pressed && styles.pressed}
                      accessibilityLabel={`Retirer ${m.name}`}
                    >
                      <Text style={styles.deleteIcon}>🗑️</Text>
                    </Pressable>
                  </>
                ) : null}
              </View>
            </View>
          );
        })}
      </View>
      <Text style={styles.noteText}>
        ★ Admin (Papa, Maman) : supprimer des tâches, ajouter/retirer des membres, changer les
        rôles. Normal (les enfants) : voir et cocher « fait », pas de suppression.
      </Text>
      <Text style={styles.noteText}>
        Pour l’instant, le rôle est local à ce téléphone : on choisit qui on est ci-dessus. La
        vraie protection viendra avec les comptes synchronisés entre les téléphones de la famille.
      </Text>

      <Text style={styles.sectionLabel}>Ajouter un membre</Text>
      {isAdmin ? (
        <View style={styles.card}>
          <TextInput
            style={styles.input}
            placeholder="Prénom (ex. Ella, Yair…)"
            placeholderTextColor={C.faint}
            value={newMemberName}
            onChangeText={setNewMemberName}
            returnKeyType="done"
            onSubmitEditing={addMember}
          />
          <View style={[styles.segmented, styles.segmentedWide]}>
            {(['normal', 'admin'] as MemberRole[]).map((role) => (
              <Pressable
                key={role}
                onPress={() => setNewMemberRole(role)}
                style={({ pressed }) => [
                  styles.segment,
                  styles.flex,
                  newMemberRole === role && styles.segmentActive,
                  pressed && styles.pressed,
                ]}
              >
                <Text
                  style={[styles.segmentText, newMemberRole === role && styles.segmentTextActive]}
                >
                  {role === 'admin' ? '★ Admin' : 'Normal'}
                </Text>
              </Pressable>
            ))}
          </View>
          <Pressable
            style={({ pressed }) => [styles.primaryButton, pressed && styles.primaryButtonPressed]}
            onPress={addMember}
          >
            <Text style={styles.primaryButtonText}>Ajouter à la famille</Text>
          </Pressable>
        </View>
      ) : (
        <Text style={styles.infoBanner}>
          🔒 Seuls les admins peuvent ajouter un membre ou changer les rôles. Demande à Papa ou
          Maman.
        </Text>
      )}

      <Text style={styles.sectionLabel}>Notifications</Text>
      <View style={styles.card}>
        <Text style={styles.cardText}>
          {notificationPermission?.granted
            ? '✅ Notifications autorisées sur ce téléphone.'
            : '🔕 Notifications refusées : les rappels ne peuvent pas arriver.'}
        </Text>
        <Pressable
          style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
          onPress={testNotification}
          disabled={testingNotification}
        >
          <Text style={styles.secondaryButtonText}>
            {testingNotification
              ? '⏳ Programmation du test…'
              : '🔔 Tester les notifications (tout de suite + 10 s)'}
          </Text>
        </Pressable>
      </View>
    </ScrollView>
  );

  const tabs: { key: Tab; label: string; icon: string }[] = [
    { key: 'taches', label: 'Tâches', icon: '✓' },
    { key: 'ajouter', label: 'Ajouter', icon: '+' },
    { key: 'famille', label: 'Famille', icon: '👨‍👩‍👧' },
  ];

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar style="dark" />
      <View style={styles.flex}>
        {tab === 'taches' ? tasksScreen : tab === 'ajouter' ? addScreen : familyScreen}
      </View>
      <View style={styles.tabBar}>
        {tabs.map((t) => {
          const active = tab === t.key;
          const isAdd = t.key === 'ajouter';
          return (
            <Pressable
              key={t.key}
              style={({ pressed }) => [styles.tabItem, pressed && styles.pressed]}
              onPress={() => setTab(t.key)}
              accessibilityLabel={t.label}
            >
              {isAdd ? (
                <View style={[styles.addTabButton, active && styles.addTabButtonActive]}>
                  <Text style={styles.addTabIcon}>+</Text>
                </View>
              ) : (
                <Text style={[styles.tabIcon, active && styles.tabIconActive]}>{t.icon}</Text>
              )}
              <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{t.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

const cardShadow = {
  shadowColor: '#1c1917',
  shadowOpacity: 0.06,
  shadowRadius: 14,
  shadowOffset: { width: 0, height: 4 },
  elevation: 2,
} as const;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  flex: { flex: 1 },
  page: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 36 },
  pressed: { opacity: 0.7 },
  rowGap: { flexDirection: 'row', gap: 10 },
  busyRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },

  headerRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  screenTitle: { fontSize: 30, fontWeight: '800', color: C.ink, letterSpacing: -0.5 },
  screenSubtitle: { fontSize: 15, color: C.muted, marginTop: 4, lineHeight: 21 },
  profilePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 12,
    ...cardShadow,
  },
  profilePillName: { fontSize: 14, fontWeight: '700', color: C.ink },
  profilePillRole: { fontSize: 12, color: C.muted },

  sectionLabel: {
    fontSize: 16,
    fontWeight: '700',
    color: C.ink,
    marginTop: 26,
    marginBottom: 10,
  },
  sectionHint: { fontSize: 13, fontWeight: '400', color: C.faint },
  noteText: { fontSize: 13.5, color: C.muted, lineHeight: 20, marginTop: 12 },
  cardText: { fontSize: 15, color: C.inkSoft, lineHeight: 22, marginBottom: 12 },
  card: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 20,
    padding: 16,
    ...cardShadow,
  },
  divider: { height: 1, backgroundColor: C.line, marginVertical: 12 },

  feedbackBanner: {
    backgroundColor: C.okSoft,
    color: C.ok,
    fontWeight: '600',
    fontSize: 14.5,
    lineHeight: 21,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginTop: 16,
    overflow: 'hidden',
  },
  infoBanner: {
    backgroundColor: C.accentSoft,
    color: C.accentDark,
    fontWeight: '600',
    fontSize: 14.5,
    lineHeight: 21,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginTop: 16,
    overflow: 'hidden',
  },
  errorText: { color: C.danger, fontWeight: '600', fontSize: 14.5, marginTop: 16 },

  /* permission */
  permissionCard: {
    backgroundColor: C.warnBg,
    borderWidth: 1,
    borderColor: C.warnLine,
    borderRadius: 20,
    padding: 16,
    marginTop: 18,
  },
  permissionTitle: { fontSize: 16, fontWeight: '800', color: C.warnInk },
  permissionText: { color: '#7c2d12', marginTop: 6, lineHeight: 21, fontSize: 14.5 },
  permissionSteps: { color: C.warnInk, fontWeight: '700', marginTop: 8, fontSize: 14 },
  permissionFeedback: {
    color: '#7c2d12',
    fontWeight: '600',
    lineHeight: 21,
    marginTop: 10,
    backgroundColor: '#ffedd5',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    overflow: 'hidden',
  },
  permissionButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 },
  permissionPrimary: {
    backgroundColor: '#ea580c',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  permissionPrimaryText: { color: '#fff', fontWeight: '700' },
  permissionSecondary: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#ea580c',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  permissionSecondaryText: { color: '#c2410c', fontWeight: '700' },

  /* filters + tasks */
  filterRow: { gap: 8, paddingVertical: 18, paddingRight: 4 },
  filterChip: {
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 9,
    backgroundColor: C.surface,
  },
  filterChipActive: { backgroundColor: C.ink, borderColor: C.ink },
  filterChipText: { fontWeight: '600', color: C.inkSoft, fontSize: 14.5 },
  filterChipTextActive: { color: '#fff' },

  emptyCard: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 20,
    padding: 28,
    alignItems: 'center',
    ...cardShadow,
  },
  emptyEmoji: { fontSize: 36, marginBottom: 10 },
  emptyTitle: { fontSize: 17, fontWeight: '700', color: C.ink, marginBottom: 6 },
  emptyText: { fontSize: 14.5, color: C.muted, textAlign: 'center', lineHeight: 21 },

  taskCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 20,
    padding: 16,
    marginBottom: 12,
    ...cardShadow,
  },
  taskCardDone: { opacity: 0.55 },
  checkCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    borderColor: C.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
    backgroundColor: C.surface,
  },
  checkCircleDone: { backgroundColor: C.accent, borderColor: C.accent },
  checkCircleText: { color: '#fff', fontWeight: '800', fontSize: 16 },
  taskTitle: { fontSize: 17, fontWeight: '700', color: C.ink, lineHeight: 23 },
  taskTitleDone: { textDecorationLine: 'line-through', color: C.muted },
  taskMembersRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 9 },
  avatarStack: { flexDirection: 'row' },
  avatarOverlap: { marginLeft: -7 },
  taskNames: { fontWeight: '600', color: C.inkSoft, fontSize: 14, flexShrink: 1 },
  taskMeta: { color: C.muted, marginTop: 7, fontSize: 14 },
  reminderPills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 9 },
  reminderPill: {
    backgroundColor: C.accentSoft,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  reminderPillText: { color: C.accentDark, fontWeight: '600', fontSize: 12.5 },
  deleteButton: { padding: 4 },
  deleteIcon: { fontSize: 17 },

  /* add form */
  titleRow: { flexDirection: 'row', gap: 10, alignItems: 'stretch' },
  input: {
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: C.surface,
    fontSize: 16,
    color: C.ink,
  },
  micButton: {
    width: 56,
    borderRadius: 14,
    backgroundColor: C.accent,
    alignItems: 'center',
    justifyContent: 'center',
    ...cardShadow,
  },
  micButtonListening: { backgroundColor: C.danger },
  micIcon: { fontSize: 24 },
  voiceHint: { fontSize: 13.5, color: C.muted, marginTop: 9, lineHeight: 19 },
  voiceMessage: {
    backgroundColor: C.warnBg,
    borderWidth: 1,
    borderColor: C.warnLine,
    color: '#7c2d12',
    fontSize: 14,
    lineHeight: 20,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginTop: 12,
    overflow: 'hidden',
  },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  memberChip: {
    borderWidth: 1.5,
    borderColor: C.line,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: C.surface,
  },
  memberChipAllActive: { backgroundColor: C.ink, borderColor: C.ink },
  memberChipText: { fontWeight: '600', color: C.inkSoft, fontSize: 15 },
  memberChipTextActive: { color: '#fff' },
  pickerButton: {
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    backgroundColor: C.surface,
  },
  pickerText: { fontWeight: '600', color: C.ink, fontSize: 15.5, textTransform: 'capitalize' },
  reminderList: { gap: 8 },
  reminderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: C.surface,
  },
  reminderRowActive: { borderColor: C.accent, backgroundColor: C.accentSoft },
  reminderCheck: {
    width: 26,
    height: 26,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#d6d3d1',
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  reminderCheckActive: { backgroundColor: C.accent, borderColor: C.accent },
  reminderCheckText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  reminderText: { fontWeight: '500', color: C.muted, fontSize: 15.5 },
  reminderTextActive: { color: C.accentDark, fontWeight: '700' },

  primaryButton: {
    backgroundColor: C.accent,
    borderRadius: 16,
    paddingVertical: 17,
    alignItems: 'center',
    marginTop: 22,
    ...cardShadow,
  },
  primaryButtonPressed: { backgroundColor: C.accentDark },
  primaryButtonText: { color: '#fff', fontWeight: '800', fontSize: 17 },
  secondaryButton: {
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 13,
    alignItems: 'center',
    backgroundColor: C.accentSoft,
    marginTop: 10,
  },
  secondaryButtonText: { fontWeight: '700', color: C.accentDark, fontSize: 15 },

  /* family */
  memberRow: { flexDirection: 'row', alignItems: 'center' },
  memberMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  memberName: { fontSize: 16.5, fontWeight: '700', color: C.ink },
  memberSub: { fontSize: 13.5, color: C.muted, marginTop: 2 },
  radio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#d6d3d1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioActive: { borderColor: C.accent },
  radioDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: C.accent },
  memberActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 12,
    marginLeft: 54,
  },
  roleBadge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  roleBadgeAdmin: { backgroundColor: '#fef3c7' },
  roleBadgeNormal: { backgroundColor: '#f5f5f4' },
  roleBadgeText: { fontSize: 12.5, fontWeight: '700', color: C.muted },
  roleBadgeTextAdmin: { color: '#92400e' },
  segmented: {
    flexDirection: 'row',
    backgroundColor: '#f5f5f4',
    borderRadius: 999,
    padding: 3,
  },
  segmentedWide: { marginTop: 12 },
  segment: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7, alignItems: 'center' },
  segmentActive: { backgroundColor: C.surface, ...cardShadow },
  segmentText: { fontSize: 13.5, fontWeight: '600', color: C.muted },
  segmentTextActive: { color: C.ink },

  /* tab bar */
  tabBar: {
    flexDirection: 'row',
    backgroundColor: C.surface,
    borderTopWidth: 1,
    borderTopColor: C.line,
    paddingTop: 8,
    paddingBottom: Platform.OS === 'ios' ? 4 : 10,
  },
  tabItem: { flex: 1, alignItems: 'center', gap: 3 },
  tabIcon: { fontSize: 20, color: C.faint, fontWeight: '700', height: 28 },
  tabIconActive: { color: C.accent },
  tabLabel: { fontSize: 12.5, fontWeight: '600', color: C.faint },
  tabLabelActive: { color: C.accentDark },
  addTabButton: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: C.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -16,
    borderWidth: 4,
    borderColor: C.bg,
    ...cardShadow,
  },
  addTabButtonActive: { backgroundColor: C.accentDark },
  addTabIcon: { color: '#fff', fontSize: 26, fontWeight: '700', lineHeight: 28 },
});
