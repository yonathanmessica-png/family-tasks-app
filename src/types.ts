export type ReminderChoice = 'veille' | 'matin' | 'heure-avant';

/**
 * admin  = parents: can delete tasks and manage members/roles.
 * normal = children: can see tasks and tick them done, cannot delete.
 * Local role on this phone for now; real enforcement needs accounts
 * + server sync between family phones.
 */
export type MemberRole = 'admin' | 'normal';

export const ROLE_LABELS: Record<MemberRole, string> = {
  admin: 'Admin',
  normal: 'Normal',
};

export interface Member {
  id: string;
  name: string;
  color: string;
  role: MemberRole;
}

export interface Task {
  id: string;
  title: string;
  /** One, several, or all family members */
  memberIds: string[];
  /** ISO date-time of the task itself */
  dueAt: string;
  /** Several reminders can be combined, e.g. veille + matin */
  reminders: ReminderChoice[];
  done: boolean;
  /** Local notification ids, so we can cancel them when the task is done/deleted */
  notificationIds: string[];
  createdAt: string;
}

export const REMINDER_LABELS: Record<ReminderChoice, string> = {
  veille: 'La veille au soir · 20h',
  matin: 'Le matin même · 7h',
  'heure-avant': '1 heure avant',
};

export const REMINDER_SHORT_LABELS: Record<ReminderChoice, string> = {
  veille: 'Veille 20h',
  matin: 'Matin 7h',
  'heure-avant': '1h avant',
};

export const REMINDER_ORDER: ReminderChoice[] = ['veille', 'matin', 'heure-avant'];

/** When should one reminder fire? Returns null if in the past. */
export function reminderDate(dueAt: string, reminder: ReminderChoice): Date | null {
  const due = new Date(dueAt);
  let when: Date;
  switch (reminder) {
    case 'veille':
      when = new Date(due);
      when.setDate(when.getDate() - 1);
      when.setHours(20, 0, 0, 0);
      break;
    case 'matin':
      when = new Date(due);
      when.setHours(7, 0, 0, 0);
      break;
    case 'heure-avant':
      when = new Date(due.getTime() - 60 * 60 * 1000);
      break;
  }
  return when.getTime() > Date.now() ? when : null;
}
