import {
  Category,
  DifficultyCooldownLimits,
  TaskCompletion,
  TaskDifficulty,
  TaskTemplate,
  UserRole,
} from '../types/models';
import { isCelebrationUnlocked } from './celebration';
import {
  getHigherDifficulties,
  isDifficultyOnCooldown,
  resolveCompletionDifficulty,
  resolveTaskDifficulty,
} from './difficultyCooldown';
import { isTaskScheduledForDate } from './recurrence';

export interface VisibleTaskItem {
  task: TaskTemplate;
  category: Category;
  isGeneral: boolean;
  difficulty: TaskDifficulty | null;
  completion: TaskCompletion | null;
  isCompleted: boolean;
  canUndo: boolean;
  isCooldownLocked: boolean;
  priorConsecutiveDays: number;
  availableHigherDifficulties: TaskDifficulty[];
  canComplete: boolean;
}

export interface KidDayView {
  activePersonal: VisibleTaskItem[];
  activeGeneral: VisibleTaskItem[];
  completedToday: VisibleTaskItem[];
  allPersonalCount: number;
  completedPersonalCount: number;
  totalGeneralCount: number;
  kidCompletedGeneralCount: number;
  celebrationUnlocked: boolean;
}

export interface BuildKidDayViewInput {
  kidUid: string;
  viewerUid: string;
  viewerRole: UserRole;
  dateStr: string;
  categories: Category[];
  tasks: TaskTemplate[];
  completions: TaskCompletion[];
  workweekDays: number[];
  timezone?: string;
  difficultyCooldownLimits?: Partial<DifficultyCooldownLimits>;
  /** @deprecated Transitional prop removed after page migration */
  maxConsecutiveTaskDays?: number;
}

export function buildKidDayView({
  kidUid,
  viewerUid,
  viewerRole,
  dateStr,
  categories,
  tasks,
  completions,
  workweekDays,
  timezone,
  difficultyCooldownLimits,
}: BuildKidDayViewInput): KidDayView {
  const categoryById = new Map<string, Category>();
  for (const cat of categories) {
    categoryById.set(cat.id, cat);
  }

  const tasksById = new Map<string, TaskTemplate>();
  for (const tk of tasks) {
    tasksById.set(tk.id, tk);
  }

  const completionByTaskId = new Map<string, TaskCompletion>();
  for (const c of completions) {
    if (c.date === dateStr) {
      completionByTaskId.set(c.taskId, c);
    }
  }

  const activePersonal: VisibleTaskItem[] = [];
  const activeGeneral: VisibleTaskItem[] = [];
  const completedToday: VisibleTaskItem[] = [];
  const scheduledPersonalTasks: TaskTemplate[] = [];
  const scheduledGeneralTasks: TaskTemplate[] = [];
  const lockedGeneralTaskIds = new Set<string>();

  const cooldownCache = new Map<
    TaskDifficulty,
    { isLocked: boolean; priorConsecutiveDays: number; limit: number }
  >();

  const sortedTasks = [...tasks].sort((a, b) => a.sortOrder - b.sortOrder);

  for (const task of sortedTasks) {
    const category = categoryById.get(task.categoryId);
    if (!category) continue;

    // Only include General categories (assignedKidId === null) or this kid's 1-kid categories
    const isGeneral = category.assignedKidId === null;
    if (!isGeneral && category.assignedKidId !== kidUid) {
      continue;
    }

    if (!isTaskScheduledForDate(task, dateStr, workweekDays, category, timezone)) {
      continue;
    }

    const completion = completionByTaskId.get(task.id) ?? null;
    const isCompleted = completion?.status === 'completed';
    const canUndo =
      isCompleted &&
      completion !== null &&
      (viewerRole === 'home_manager' || completion.completedByUid === viewerUid);

    const difficulty: TaskDifficulty | null = isGeneral
      ? isCompleted && completion
        ? resolveCompletionDifficulty(completion, tasksById)
        : resolveTaskDifficulty(task.difficulty)
      : null;

    let cooldown = { isLocked: false, priorConsecutiveDays: 0 };
    if (!isCompleted && isGeneral && difficulty) {
      let cached = cooldownCache.get(difficulty);
      if (!cached) {
        cached = isDifficultyOnCooldown({
          difficulty,
          isGeneral: true,
          kidUid,
          dateStr,
          completions,
          tasksById,
          difficultyCooldownLimits,
        });
        cooldownCache.set(difficulty, cached);
      }
      cooldown = cached;
    }

    const isCooldownLocked = cooldown.isLocked;
    const canComplete = !isCompleted && (!isCooldownLocked || viewerRole === 'home_manager');

    if (isGeneral && !isCompleted && isCooldownLocked) {
      lockedGeneralTaskIds.add(task.id);
    }

    const item: VisibleTaskItem = {
      task,
      category,
      isGeneral,
      difficulty,
      completion,
      isCompleted,
      canUndo,
      isCooldownLocked,
      priorConsecutiveDays: cooldown.priorConsecutiveDays,
      availableHigherDifficulties: [],
      canComplete,
    };

    if (isGeneral) {
      scheduledGeneralTasks.push(task);
      if (isCompleted) {
        completedToday.push(item);
      } else {
        activeGeneral.push(item);
      }
    } else {
      scheduledPersonalTasks.push(task);
      if (isCompleted) {
        completedToday.push(item);
      } else {
        activePersonal.push(item);
      }
    }
  }

  const unlockedGeneralDifficulties = new Set<TaskDifficulty>();
  for (const item of activeGeneral) {
    if (!item.isCooldownLocked && item.difficulty) {
      unlockedGeneralDifficulties.add(item.difficulty);
    }
  }
  for (const item of activeGeneral) {
    if (item.isCooldownLocked && item.difficulty) {
      item.availableHigherDifficulties = getHigherDifficulties(item.difficulty).filter((d) =>
        unlockedGeneralDifficulties.has(d)
      );
    }
  }

  const completedPersonalCount = scheduledPersonalTasks.filter(
    (t) => completionByTaskId.get(t.id)?.status === 'completed'
  ).length;

  const kidCompletedGeneralCount = scheduledGeneralTasks.filter((t) => {
    const c = completionByTaskId.get(t.id);
    return c?.status === 'completed' && c.completedByUid === kidUid;
  }).length;

  const dayCompletions = completions.filter((c) => c.date === dateStr);
  const celebrationUnlocked = isCelebrationUnlocked({
    personalTasks: scheduledPersonalTasks,
    generalTasks: scheduledGeneralTasks,
    completions: dayCompletions,
    kidUid,
    lockedGeneralTaskIds,
  });

  return {
    activePersonal,
    activeGeneral,
    completedToday,
    allPersonalCount: scheduledPersonalTasks.length,
    completedPersonalCount,
    totalGeneralCount: scheduledGeneralTasks.length,
    kidCompletedGeneralCount,
    celebrationUnlocked,
  };
}
