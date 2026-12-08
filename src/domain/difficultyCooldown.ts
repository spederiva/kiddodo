import {
  DifficultyCooldownLimits,
  TaskCompletion,
  TaskDifficulty,
  TaskTemplate,
} from '../types/models';
import { shiftDate } from './dateUtils';

export const DEFAULT_TASK_DIFFICULTY: TaskDifficulty = 'medium';

export const DEFAULT_DIFFICULTY_COOLDOWN_LIMITS: DifficultyCooldownLimits = {
  easy: 2,
  medium: 3,
  hard: 0,
};

export const DIFFICULTY_COOLDOWN_UPPER_BOUND = 30;

export const TASK_DIFFICULTIES: readonly TaskDifficulty[] = ['easy', 'medium', 'hard'];

function isValidDifficulty(value: unknown): value is TaskDifficulty {
  return value === 'easy' || value === 'medium' || value === 'hard';
}

function clampTierLimit(value: number | undefined | null, fallback: number): number {
  if (value === undefined || value === null || Number.isNaN(value)) {
    return fallback;
  }
  const floored = Math.floor(value);
  if (floored < 0) return 0;
  if (floored > DIFFICULTY_COOLDOWN_UPPER_BOUND) return DIFFICULTY_COOLDOWN_UPPER_BOUND;
  return floored;
}

export function resolveTaskDifficulty(value?: TaskDifficulty | null): TaskDifficulty {
  return isValidDifficulty(value) ? value : DEFAULT_TASK_DIFFICULTY;
}

export function resolveCompletionDifficulty(
  completion: Pick<TaskCompletion, 'taskId' | 'difficulty'>,
  tasksById?: ReadonlyMap<string, Pick<TaskTemplate, 'difficulty'>>
): TaskDifficulty {
  if (isValidDifficulty(completion.difficulty)) {
    return completion.difficulty;
  }
  const templateDifficulty = tasksById?.get(completion.taskId)?.difficulty;
  return resolveTaskDifficulty(templateDifficulty);
}

export function resolveDifficultyCooldownLimits(
  limits?: Partial<DifficultyCooldownLimits> | null
): DifficultyCooldownLimits {
  return {
    easy: clampTierLimit(limits?.easy, DEFAULT_DIFFICULTY_COOLDOWN_LIMITS.easy),
    medium: clampTierLimit(limits?.medium, DEFAULT_DIFFICULTY_COOLDOWN_LIMITS.medium),
    hard: clampTierLimit(limits?.hard, DEFAULT_DIFFICULTY_COOLDOWN_LIMITS.hard),
  };
}

export function getMaxCooldownLookbackDays(
  limits?: Partial<DifficultyCooldownLimits> | null
): number {
  const resolved = resolveDifficultyCooldownLimits(limits);
  return Math.max(resolved.easy, resolved.medium, resolved.hard);
}

export function getLookbackStartDate(
  dateStr: string,
  limits?: Partial<DifficultyCooldownLimits> | null
): string {
  const maxDays = getMaxCooldownLookbackDays(limits);
  return maxDays > 0 ? shiftDate(dateStr, -maxDays) : dateStr;
}

export function getHigherDifficulties(difficulty: TaskDifficulty): TaskDifficulty[] {
  if (difficulty === 'easy') return ['medium', 'hard'];
  if (difficulty === 'medium') return ['hard'];
  return [];
}

export function countPriorConsecutiveDifficultyDays({
  difficulty,
  kidUid,
  dateStr,
  completions,
  tasksById,
  maxDaysToCheck,
}: {
  difficulty: TaskDifficulty;
  kidUid: string;
  dateStr: string;
  completions: TaskCompletion[];
  tasksById?: ReadonlyMap<string, Pick<TaskTemplate, 'difficulty'>>;
  maxDaysToCheck: number;
}): number {
  if (maxDaysToCheck <= 0) return 0;

  const eligibleDates = new Set<string>();
  for (const c of completions) {
    if (
      c.status === 'completed' &&
      c.completedByUid === kidUid &&
      c.assignedKidId === null &&
      resolveCompletionDifficulty(c, tasksById) === difficulty
    ) {
      eligibleDates.add(c.date);
    }
  }

  let streak = 0;
  for (let i = 1; i <= maxDaysToCheck; i++) {
    const priorDate = shiftDate(dateStr, -i);
    if (eligibleDates.has(priorDate)) {
      streak++;
    } else {
      break;
    }
  }
  return streak;
}

export function isDifficultyOnCooldown({
  difficulty,
  isGeneral,
  kidUid,
  dateStr,
  completions,
  tasksById,
  difficultyCooldownLimits,
}: {
  difficulty: TaskDifficulty;
  isGeneral: boolean;
  kidUid: string;
  dateStr: string;
  completions: TaskCompletion[];
  tasksById?: ReadonlyMap<string, Pick<TaskTemplate, 'difficulty'>>;
  difficultyCooldownLimits?: Partial<DifficultyCooldownLimits> | null;
}): { isLocked: boolean; priorConsecutiveDays: number; limit: number } {
  if (!isGeneral) {
    return { isLocked: false, priorConsecutiveDays: 0, limit: 0 };
  }

  const resolvedLimits = resolveDifficultyCooldownLimits(difficultyCooldownLimits);
  const limit = resolvedLimits[difficulty];
  if (limit === 0) {
    return { isLocked: false, priorConsecutiveDays: 0, limit: 0 };
  }

  const priorConsecutiveDays = countPriorConsecutiveDifficultyDays({
    difficulty,
    kidUid,
    dateStr,
    completions,
    tasksById,
    maxDaysToCheck: limit,
  });

  return {
    isLocked: priorConsecutiveDays >= limit,
    priorConsecutiveDays,
    limit,
  };
}
