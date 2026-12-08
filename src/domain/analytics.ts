import {
  Category,
  DifficultyCooldownLimits,
  TaskCompletion,
  TaskDifficulty,
  TaskTemplate,
  UserProfile,
} from '../types/models';
import { isCelebrationUnlocked } from './celebration';
import {
  isDifficultyOnCooldown,
  resolveCompletionDifficulty,
  resolveTaskDifficulty,
} from './difficultyCooldown';
import { isTaskScheduledForDate } from './recurrence';

export interface DailyKidBreakdown {
  date: string;
  personalScheduled: number;
  personalCompleted: number;
  generalCompleted: number;
}

export interface KidStatsResult {
  kidUid: string;
  personalScheduled: number;
  personalCompleted: number;
  personalRatePct: number;
  generalCompletedCount: number;
  generalCompletedByDifficulty: {
    easy: number;
    medium: number;
    hard: number;
  };
  dailyBreakdown: DailyKidBreakdown[];
}

export interface SnapshotTaskEntry {
  task: TaskTemplate;
  category: Category;
  difficulty: TaskDifficulty | null;
  completion: TaskCompletion | null;
  isCompleted: boolean;
}

export interface KidDaySnapshot {
  kid: UserProfile;
  personalTasks: SnapshotTaskEntry[];
  personalCompletedCount: number;
  personalTotalCount: number;
  generalCompletedByKidCount: number;
  celebrationUnlocked: boolean;
}

export interface FamilyDaySnapshot {
  dateStr: string;
  kids: KidDaySnapshot[];
  generalTasks: SnapshotTaskEntry[];
  generalCompletedCount: number;
  generalTotalCount: number;
}

export function computeKidStats({
  kidUid,
  dateRange,
  categories,
  tasks,
  completions,
  workweekDays,
  timezone,
}: {
  kidUid: string;
  dateRange: string[];
  categories: Category[];
  tasks: TaskTemplate[];
  completions: TaskCompletion[];
  workweekDays: number[];
  timezone?: string;
}): KidStatsResult {
  const categoryById = new Map<string, Category>();
  for (const c of categories) categoryById.set(c.id, c);

  const tasksById = new Map<string, TaskTemplate>();
  for (const t of tasks) tasksById.set(t.id, t);

  const completionByKey = new Map<string, TaskCompletion>();
  for (const comp of completions) {
    if (comp.status === 'completed') {
      completionByKey.set(`${comp.date}_${comp.taskId}`, comp);
    }
  }

  let personalScheduled = 0;
  let personalCompleted = 0;
  let generalCompletedCount = 0;
  const generalCompletedByDifficulty = { easy: 0, medium: 0, hard: 0 };
  const dailyBreakdown: DailyKidBreakdown[] = [];

  for (const dateStr of dateRange) {
    let dayPersonalScheduled = 0;
    let dayPersonalCompleted = 0;
    let dayGeneralCompleted = 0;

    for (const task of tasks) {
      const cat = categoryById.get(task.categoryId);
      if (!cat) continue;
      if (!isTaskScheduledForDate(task, dateStr, workweekDays, cat, timezone)) continue;

      const comp = completionByKey.get(`${dateStr}_${task.id}`);
      if (cat.assignedKidId === kidUid) {
        dayPersonalScheduled++;
        if (comp) {
          dayPersonalCompleted++;
        }
      } else if (cat.assignedKidId === null) {
        if (comp && comp.completedByUid === kidUid) {
          dayGeneralCompleted++;
          const diff = resolveCompletionDifficulty(comp, tasksById);
          generalCompletedByDifficulty[diff]++;
        }
      }
    }

    personalScheduled += dayPersonalScheduled;
    personalCompleted += dayPersonalCompleted;
    generalCompletedCount += dayGeneralCompleted;
    dailyBreakdown.push({
      date: dateStr,
      personalScheduled: dayPersonalScheduled,
      personalCompleted: dayPersonalCompleted,
      generalCompleted: dayGeneralCompleted,
    });
  }

  const personalRatePct =
    personalScheduled === 0 ? 100 : Math.round((personalCompleted / personalScheduled) * 100);

  return {
    kidUid,
    personalScheduled,
    personalCompleted,
    personalRatePct,
    generalCompletedCount,
    generalCompletedByDifficulty,
    dailyBreakdown,
  };
}

export function computeFamilyDaySnapshot({
  dateStr,
  kids,
  categories,
  tasks,
  completions,
  workweekDays,
  timezone,
  difficultyCooldownLimits,
}: {
  dateStr: string;
  kids: UserProfile[];
  categories: Category[];
  tasks: TaskTemplate[];
  completions: TaskCompletion[];
  workweekDays: number[];
  timezone?: string;
  difficultyCooldownLimits?: Partial<DifficultyCooldownLimits>;
  /** @deprecated Transitional prop removed after page migration */
  maxConsecutiveTaskDays?: number;
}): FamilyDaySnapshot {
  const categoryById = new Map<string, Category>();
  for (const c of categories) categoryById.set(c.id, c);

  const tasksById = new Map<string, TaskTemplate>();
  for (const t of tasks) tasksById.set(t.id, t);

  const dayCompletions = completions.filter((c) => c.date === dateStr);
  const completionByTaskId = new Map<string, TaskCompletion>();
  for (const c of dayCompletions) {
    completionByTaskId.set(c.taskId, c);
  }

  const sortedTasks = [...tasks].sort((a, b) => a.sortOrder - b.sortOrder);

  const generalTasks: SnapshotTaskEntry[] = [];
  for (const task of sortedTasks) {
    const cat = categoryById.get(task.categoryId);
    if (!cat || cat.assignedKidId !== null) continue;
    if (!isTaskScheduledForDate(task, dateStr, workweekDays, cat, timezone)) continue;

    const comp = completionByTaskId.get(task.id) ?? null;
    const isCompleted = comp?.status === 'completed';
    const difficulty: TaskDifficulty =
      isCompleted && comp
        ? resolveCompletionDifficulty(comp, tasksById)
        : resolveTaskDifficulty(task.difficulty);

    generalTasks.push({
      task,
      category: cat,
      difficulty,
      completion: comp,
      isCompleted,
    });
  }

  const kidSnapshots: KidDaySnapshot[] = kids
    .filter((k) => k.role === 'kid' && k.deletedAt === null)
    .map((kid) => {
      const personalTasks: SnapshotTaskEntry[] = [];
      for (const task of sortedTasks) {
        const cat = categoryById.get(task.categoryId);
        if (!cat || cat.assignedKidId !== kid.uid) continue;
        if (!isTaskScheduledForDate(task, dateStr, workweekDays, cat, timezone)) continue;

        const comp = completionByTaskId.get(task.id) ?? null;
        personalTasks.push({
          task,
          category: cat,
          difficulty: null,
          completion: comp,
          isCompleted: comp?.status === 'completed',
        });
      }

      const personalCompletedCount = personalTasks.filter((t) => t.isCompleted).length;
      const generalCompletedByKidCount = generalTasks.filter(
        (g) => g.isCompleted && g.completion?.completedByUid === kid.uid
      ).length;

      const lockedGeneralTaskIds = new Set<string>();
      const cooldownByDifficulty = new Map<TaskDifficulty, boolean>();
      for (const g of generalTasks) {
        if (!g.isCompleted && g.difficulty) {
          let isLocked = cooldownByDifficulty.get(g.difficulty);
          if (isLocked === undefined) {
            isLocked = isDifficultyOnCooldown({
              difficulty: g.difficulty,
              isGeneral: true,
              kidUid: kid.uid,
              dateStr,
              completions,
              tasksById,
              difficultyCooldownLimits,
            }).isLocked;
            cooldownByDifficulty.set(g.difficulty, isLocked);
          }
          if (isLocked) {
            lockedGeneralTaskIds.add(g.task.id);
          }
        }
      }

      const celebrationUnlocked = isCelebrationUnlocked({
        personalTasks: personalTasks.map((p) => p.task),
        generalTasks: generalTasks.map((g) => g.task),
        completions: dayCompletions,
        kidUid: kid.uid,
        lockedGeneralTaskIds,
      });

      return {
        kid,
        personalTasks,
        personalCompletedCount,
        personalTotalCount: personalTasks.length,
        generalCompletedByKidCount,
        celebrationUnlocked,
      };
    });

  return {
    dateStr,
    kids: kidSnapshots,
    generalTasks,
    generalCompletedCount: generalTasks.filter((g) => g.isCompleted).length,
    generalTotalCount: generalTasks.length,
  };
}
