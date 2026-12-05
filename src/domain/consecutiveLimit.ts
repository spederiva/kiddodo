import { TaskCompletion } from '../types/models';
import { shiftDate } from './dateUtils';

export const DEFAULT_MAX_CONSECUTIVE_TASK_DAYS = 3;
export const MAX_CONSECUTIVE_TASK_DAYS_UPPER_BOUND = 30;

export function resolveMaxConsecutiveTaskDays(value?: number | null): number {
  if (value === undefined || value === null || Number.isNaN(value)) {
    return DEFAULT_MAX_CONSECUTIVE_TASK_DAYS;
  }
  const floored = Math.floor(value);
  if (floored < 0) return 0;
  if (floored > MAX_CONSECUTIVE_TASK_DAYS_UPPER_BOUND) {
    return MAX_CONSECUTIVE_TASK_DAYS_UPPER_BOUND;
  }
  return floored;
}

export function getLookbackStartDate(dateStr: string, maxConsecutiveDays: number): string {
  const days = resolveMaxConsecutiveTaskDays(maxConsecutiveDays);
  return days > 0 ? shiftDate(dateStr, -days) : dateStr;
}

export function countPriorConsecutiveDays({
  taskId,
  kidUid,
  dateStr,
  completions,
  maxDaysToCheck,
}: {
  taskId: string;
  kidUid: string;
  dateStr: string;
  completions: TaskCompletion[];
  maxDaysToCheck: number;
}): number {
  if (maxDaysToCheck <= 0) return 0;

  const byDateAndTask = new Map<string, TaskCompletion>();
  for (const c of completions) {
    byDateAndTask.set(`${c.date}_${c.taskId}`, c);
  }

  let streak = 0;
  for (let i = 1; i <= maxDaysToCheck; i++) {
    const priorDate = shiftDate(dateStr, -i);
    const comp = byDateAndTask.get(`${priorDate}_${taskId}`);
    if (comp && comp.status === 'completed' && comp.completedByUid === kidUid) {
      streak++;
    } else {
      break;
    }
  }
  return streak;
}

export function isTaskOnConsecutiveCooldown({
  taskId,
  isGeneral,
  kidUid,
  dateStr,
  completions,
  maxConsecutiveTaskDays,
}: {
  taskId: string;
  isGeneral: boolean;
  kidUid: string;
  dateStr: string;
  completions: TaskCompletion[];
  maxConsecutiveTaskDays?: number | null;
}): { isLocked: boolean; priorConsecutiveDays: number; limit: number } {
  const limit = resolveMaxConsecutiveTaskDays(maxConsecutiveTaskDays);
  if (!isGeneral || limit === 0) {
    return { isLocked: false, priorConsecutiveDays: 0, limit };
  }

  const priorConsecutiveDays = countPriorConsecutiveDays({
    taskId,
    kidUid,
    dateStr,
    completions,
    maxDaysToCheck: limit,
  });

  return {
    isLocked: priorConsecutiveDays >= limit,
    priorConsecutiveDays,
    limit,
  };
}
