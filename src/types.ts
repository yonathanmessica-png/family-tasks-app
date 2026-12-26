export type ReminderChoice = 'veille' | 'matin' | 'heure-avant' | 'aucun';

export interface Member {
  id: string;
  name: string;
  color: string;
}

export interface Task {
  id: string;
  title: string;
  memberId: string;
  /** ISO date-time of the task itself */
  dueAt: string;
  reminder: ReminderChoice;
  done: boolean;
  /** Local notification id, so we can cancel it when the task is done/deleted */
  notificationId?: string;
  createdAt: string;
}

export const REMINDER_LABELS: Record<ReminderChoice, string> = {
  veille: 'La veille au soir (20h)',
  matin: 'Le matin même (7h)',
  'heure-avant': '1 heure avant',
  aucun: 'Pas de rappel',
};

/** When should the reminder fire? Returns null if in the past or disabled. */
export function reminderDate(task: Pick<Task, 'dueAt' | 'reminder'>): Date | null {
  const due = new Date(task.dueAt);
  let when: Date;
  switch (task.reminder) {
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
    default:
      return null;
  }
  return when.getTime() > Date.now() ? when : null;
}
