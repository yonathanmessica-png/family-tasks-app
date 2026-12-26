import DateTimePicker from '@react-native-community/datetimepicker';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Platform,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { cancelTaskReminder, ensureNotificationPermission, scheduleTaskReminder } from './src/notifications';
import { loadMembers, loadTasks, saveMembers, saveTasks } from './src/storage';
import { REMINDER_LABELS, type Member, type ReminderChoice, type Task } from './src/types';

const MEMBER_COLORS = ['#2563eb', '#db2777', '#059669', '#d97706', '#7c3aed', '#0891b2'];
const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

function dayLabel(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const tomorrow = new Date(today.getTime() + 86400000);
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  const time = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  if (same(d, today)) return `Aujourd'hui · ${time}`;
  if (same(d, tomorrow)) return `Demain · ${time}`;
  return `${d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })} · ${time}`;
}

export default function App() {
  const [members, setMembers] = useState<Member[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [filterMemberId, setFilterMemberId] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [assigneeId, setAssigneeId] = useState<string | null>(null);
  const [dueAt, setDueAt] = useState<Date>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(8, 0, 0, 0);
    return d;
  });
  const [reminder, setReminder] = useState<ReminderChoice>('veille');
  const [picker, setPicker] = useState<'date' | 'time' | null>(null);
  const [newMemberName, setNewMemberName] = useState('');

  useEffect(() => {
    (async () => {
      const [m, t] = await Promise.all([loadMembers(), loadTasks()]);
      setMembers(m);
      setTasks(t);
      setAssigneeId(m[0]?.id ?? null);
      ensureNotificationPermission().catch(() => undefined);
    })();
  }, []);

  const memberById = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);

  const visibleTasks = useMemo(() => {
    const list = tasks.filter((t) => !filterMemberId || t.memberId === filterMemberId);
    return [...list].sort((a, b) => {
      if (a.done !== b.done) return a.done ? 1 : -1;
      return a.dueAt.localeCompare(b.dueAt);
    });
  }, [tasks, filterMemberId]);

  async function persistTasks(next: Task[]) {
    setTasks(next);
    await saveTasks(next);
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
    if (!assigneeId) setAssigneeId(member.id);
    await saveMembers(next);
  }

  async function addTask() {
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      Alert.alert('Il manque le titre', 'Écris ce qu’il faut faire, par exemple « Devoirs de géométrie ».');
      return;
    }
    if (!assigneeId) {
      Alert.alert('Pour qui ?', 'Choisis un membre de la famille.');
      return;
    }
    const task: Task = {
      id: uid(),
      title: cleanTitle,
      memberId: assigneeId,
      dueAt: dueAt.toISOString(),
      reminder,
      done: false,
      createdAt: new Date().toISOString(),
    };
    task.notificationId = await scheduleTaskReminder(task, memberById.get(assigneeId));
    await persistTasks([task, ...tasks]);
    setTitle('');
  }

  async function toggleDone(task: Task) {
    if (!task.done) await cancelTaskReminder(task);
    const updated: Task = {
      ...task,
      done: !task.done,
      notificationId: task.done
        ? await scheduleTaskReminder(task, memberById.get(task.memberId))
        : undefined,
    };
    await persistTasks(tasks.map((t) => (t.id === task.id ? updated : t)));
  }

  async function deleteTask(task: Task) {
    await cancelTaskReminder(task);
    await persistTasks(tasks.filter((t) => t.id !== task.id));
  }

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar style="dark" />
      <Text style={styles.h1}>Famille — qui fait quoi ?</Text>

      <View style={styles.card}>
        <Text style={styles.h2}>Nouvelle tâche</Text>
        <TextInput
          style={styles.input}
          placeholder="Ex. Devoirs de géométrie, rendez-vous médecin…"
          value={title}
          onChangeText={setTitle}
        />

        <Text style={styles.label}>Pour qui ?</Text>
        <View style={styles.chips}>
          {members.map((m) => (
            <Pressable
              key={m.id}
              onPress={() => setAssigneeId(m.id)}
              style={[styles.chip, { borderColor: m.color }, assigneeId === m.id && { backgroundColor: m.color }]}
            >
              <Text style={[styles.chipText, assigneeId === m.id && styles.chipTextActive]}>{m.name}</Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.row}>
          <TextInput
            style={[styles.input, styles.flex]}
            placeholder="Ajouter un membre (prénom)"
            value={newMemberName}
            onChangeText={setNewMemberName}
          />
          <Pressable style={styles.smallButton} onPress={addMember}>
            <Text style={styles.smallButtonText}>+ Membre</Text>
          </Pressable>
        </View>

        <Text style={styles.label}>Quand ?</Text>
        <View style={styles.row}>
          <Pressable style={[styles.smallButton, styles.flex]} onPress={() => setPicker('date')}>
            <Text style={styles.smallButtonText}>{dueAt.toLocaleDateString('fr-FR')}</Text>
          </Pressable>
          <Pressable style={[styles.smallButton, styles.flex]} onPress={() => setPicker('time')}>
            <Text style={styles.smallButtonText}>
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
          <Pressable style={styles.smallButton} onPress={() => setPicker(null)}>
            <Text style={styles.smallButtonText}>OK</Text>
          </Pressable>
        )}

        <Text style={styles.label}>Rappel (notification)</Text>
        <View style={styles.chips}>
          {(Object.keys(REMINDER_LABELS) as ReminderChoice[]).map((key) => (
            <Pressable
              key={key}
              onPress={() => setReminder(key)}
              style={[styles.chip, reminder === key && styles.chipSelected]}
            >
              <Text style={[styles.chipText, reminder === key && styles.chipTextActive]}>
                {REMINDER_LABELS[key]}
              </Text>
            </Pressable>
          ))}
        </View>

        <Pressable style={styles.primaryButton} onPress={addTask}>
          <Text style={styles.primaryButtonText}>Ajouter la tâche</Text>
        </Pressable>
      </View>

      <View style={styles.chips}>
        <Pressable
          onPress={() => setFilterMemberId(null)}
          style={[styles.chip, !filterMemberId && styles.chipSelected]}
        >
          <Text style={[styles.chipText, !filterMemberId && styles.chipTextActive]}>Toute la famille</Text>
        </Pressable>
        {members.map((m) => (
          <Pressable
            key={m.id}
            onPress={() => setFilterMemberId(m.id)}
            style={[styles.chip, { borderColor: m.color }, filterMemberId === m.id && { backgroundColor: m.color }]}
          >
            <Text style={[styles.chipText, filterMemberId === m.id && styles.chipTextActive]}>{m.name}</Text>
          </Pressable>
        ))}
      </View>

      <FlatList
        data={visibleTasks}
        keyExtractor={(t) => t.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={<Text style={styles.empty}>Rien à faire pour le moment. Tranquille 😎</Text>}
        renderItem={({ item }) => {
          const member = memberById.get(item.memberId);
          return (
            <View style={[styles.task, item.done && styles.taskDone]}>
              <Pressable style={styles.checkbox} onPress={() => toggleDone(item)}>
                <Text style={styles.checkboxText}>{item.done ? '✓' : ''}</Text>
              </Pressable>
              <View style={styles.flex}>
                <Text style={[styles.taskTitle, item.done && styles.taskTitleDone]}>{item.title}</Text>
                <Text style={styles.taskMeta}>
                  <Text style={{ color: member?.color, fontWeight: '700' }}>{member?.name ?? '?'}</Text>
                  {' · '}
                  {dayLabel(item.dueAt)}
                  {' · rappel : '}
                  {REMINDER_LABELS[item.reminder]}
                </Text>
              </View>
              <Pressable onPress={() => deleteTask(item)} hitSlop={8}>
                <Text style={styles.delete}>✕</Text>
              </Pressable>
            </View>
          );
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f8fafc', paddingHorizontal: 16, paddingTop: 12 },
  h1: { fontSize: 24, fontWeight: '800', marginBottom: 12 },
  h2: { fontSize: 17, fontWeight: '700', marginBottom: 8 },
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 14, marginBottom: 12, elevation: 2 },
  label: { fontWeight: '700', marginTop: 12, marginBottom: 6 },
  input: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: '#fff' },
  row: { flexDirection: 'row', gap: 8, marginTop: 8, alignItems: 'center' },
  flex: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  chip: { borderWidth: 1.5, borderColor: '#94a3b8', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: '#fff' },
  chipSelected: { backgroundColor: '#0f172a', borderColor: '#0f172a' },
  chipText: { fontWeight: '600' },
  chipTextActive: { color: '#fff' },
  smallButton: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, alignItems: 'center', backgroundColor: '#f1f5f9' },
  smallButtonText: { fontWeight: '600' },
  primaryButton: { backgroundColor: '#2563eb', borderRadius: 12, paddingVertical: 13, alignItems: 'center', marginTop: 14 },
  primaryButtonText: { color: '#fff', fontWeight: '800', fontSize: 16 },
  list: { paddingBottom: 24, gap: 8 },
  empty: { textAlign: 'center', color: '#64748b', marginTop: 24 },
  task: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: 14, padding: 12 },
  taskDone: { opacity: 0.55 },
  checkbox: { width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: '#2563eb', alignItems: 'center', justifyContent: 'center' },
  checkboxText: { color: '#2563eb', fontWeight: '900', fontSize: 17 },
  taskTitle: { fontSize: 16, fontWeight: '700' },
  taskTitleDone: { textDecorationLine: 'line-through' },
  taskMeta: { color: '#475569', marginTop: 2 },
  delete: { color: '#94a3b8', fontSize: 18, paddingHorizontal: 4 },
});
