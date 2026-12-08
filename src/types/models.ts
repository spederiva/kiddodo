export type UserRole = 'home_manager' | 'kid';

export type CategoryColor =
  | 'blue'
  | 'green'
  | 'orange'
  | 'pink'
  | 'purple'
  | 'red'
  | 'teal'
  | 'yellow';

export type TaskRecurrence =
  | { type: 'daily' }
  | { type: 'weekdays' }
  | { type: 'days_of_week'; days: number[] } // 0 = Sun .. 6 = Sat
  | { type: 'one_time'; date: string }; // YYYY-MM-DD

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  avatarId: string;
  preferredLang: string;
  isSystemAdmin: boolean;
  householdId: string | null;
  role: UserRole | null;
  inviteToken?: string | null;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}

export type TaskDifficulty = 'easy' | 'medium' | 'hard';

export interface DifficultyCooldownLimits {
  easy: number;
  medium: number;
  hard: number;
}

export interface Household {
  id: string;
  name: string;
  defaultLang: string;
  workweekDays: number[]; // e.g. [0,1,2,3,4] or [1,2,3,4,5]
  timezone: string;
  difficultyCooldownLimits?: DifficultyCooldownLimits; // Default: { easy: 2, medium: 3, hard: 0 }
  /** @deprecated Superseded by difficultyCooldownLimits */
  maxConsecutiveTaskDays?: number;
  createdByUid: string;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}

export interface Category {
  id: string;
  name: string;
  color: CategoryColor;
  icon: string;
  assignedKidId: string | null; // null = General (shared), string = 1-kid category
  sortOrder: number;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}

export interface TaskTemplate {
  id: string;
  title: string;
  description: string;
  categoryId: string;
  difficulty?: TaskDifficulty | null; // General tasks only; null/omitted for personal tasks
  recurrence: TaskRecurrence;
  activeFrom: string; // YYYY-MM-DD
  sortOrder: number;
  createdByUid: string;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}

export interface TaskCompletion {
  id: string; // `${date}_${taskId}`
  taskId: string;
  categoryId: string;
  assignedKidId: string | null;
  difficulty?: TaskDifficulty | null; // Snapshotted on General task completion
  date: string; // YYYY-MM-DD
  status: 'completed' | 'undone';
  completedByUid: string;
  markedByUid: string;
  completedAt: number;
  undoneAt: number | null;
  undoneByUid: string | null;
}

export interface TaskComment {
  id: string;
  taskId: string;
  date: string; // YYYY-MM-DD
  authorUid: string;
  authorName: string;
  authorAvatarId: string;
  text: string;
  createdAt: number;
  deletedAt: number | null;
}

export interface Invite {
  token: string;
  householdId: string;
  householdName: string;
  targetRole: UserRole;
  invitedLabel: string;
  targetEmail: string | null;
  status: 'pending' | 'accepted' | 'revoked';
  invitedByUid: string;
  acceptedByUid: string | null;
  expiresAt: number; // epoch ms (stored as Timestamp in Firestore, converted to ms in service)
  createdAt: number;
}

export type AuditAction =
  | 'household_created'
  | 'household_updated'
  | 'member_joined'
  | 'member_updated'
  | 'member_deleted'
  | 'member_restored'
  | 'member_purged'
  | 'invite_created'
  | 'invite_revoked'
  | 'category_created'
  | 'category_updated'
  | 'category_deleted'
  | 'category_restored'
  | 'category_purged'
  | 'task_created'
  | 'task_updated'
  | 'task_deleted'
  | 'task_restored'
  | 'task_purged'
  | 'task_completed'
  | 'task_undone'
  | 'comment_added';

export interface AuditLog {
  id: string;
  action: AuditAction;
  actorUid: string;
  actorName: string;
  targetType: 'household' | 'user' | 'invite' | 'category' | 'task' | 'completion' | 'comment';
  targetId: string;
  metadata?: Record<string, string | number | boolean | null>;
  createdAt: number;
}

export interface TranslationDoc {
  langCode: string;
  name: string;
  dir: 'ltr' | 'rtl';
  enabled: boolean;
  strings: Record<string, string>;
  updatedAt: number;
  updatedByUid: string;
}
