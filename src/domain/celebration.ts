import { TaskCompletion, TaskTemplate } from '../types/models';

export interface CelebrationInput {
  personalTasks: TaskTemplate[];
  generalTasks: TaskTemplate[];
  completions: TaskCompletion[];
  kidUid: string;
  lockedGeneralTaskIds?: ReadonlySet<string>;
}

/**
 * Celebration triggers when:
 * 1. At least 1 task (personal or general) is scheduled today, AND
 * 2. All of the kid's personal tasks today are completed, AND
 * 3. Either:
 *    - the kid completed at least 1 general task today, OR
 *    - 0 general tasks are scheduled today, OR
 *    - 0 uncompleted general tasks remain today (all done by siblings).
 */
export function isCelebrationUnlocked({
  personalTasks,
  generalTasks,
  completions,
  kidUid,
  lockedGeneralTaskIds,
}: CelebrationInput): boolean {
  if (personalTasks.length + generalTasks.length === 0) {
    return false;
  }

  const completedMap = new Map<string, TaskCompletion>();
  for (const c of completions) {
    if (c.status === 'completed') {
      completedMap.set(c.taskId, c);
    }
  }

  const allPersonalDone = personalTasks.every((t) => completedMap.has(t.id));
  if (!allPersonalDone) {
    return false;
  }

  if (generalTasks.length === 0) {
    return true;
  }

  let kidCompletedGeneral = 0;
  let uncompletedGeneral = 0;

  for (const g of generalTasks) {
    const comp = completedMap.get(g.id);
    if (!comp) {
      if (!lockedGeneralTaskIds?.has(g.id)) {
        uncompletedGeneral++;
      }
    } else if (comp.completedByUid === kidUid) {
      kidCompletedGeneral++;
    }
  }

  return kidCompletedGeneral >= 1 || uncompletedGeneral === 0;
}
