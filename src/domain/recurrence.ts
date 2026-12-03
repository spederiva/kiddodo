import { Category, TaskTemplate } from '../types/models';
import { epochToDateString, getDayOfWeek } from './dateUtils';

/**
 * Determines whether a task template is scheduled on `dateStr` (YYYY-MM-DD),
 * taking into account activeFrom, soft-deletion cutoff, category soft-deletion,
 * and the household's configured workweekDays.
 */
export function isTaskScheduledForDate(
  task: TaskTemplate,
  dateStr: string,
  workweekDays: number[],
  category?: Category,
  timezone?: string
): boolean {
  if (dateStr < task.activeFrom) {
    return false;
  }

  if (task.deletedAt != null) {
    const deletedDate = epochToDateString(task.deletedAt, timezone);
    if (dateStr >= deletedDate) {
      return false;
    }
  }

  if (category && category.deletedAt != null) {
    const catDeletedDate = epochToDateString(category.deletedAt, timezone);
    if (dateStr >= catDeletedDate) {
      return false;
    }
  }

  const dow = getDayOfWeek(dateStr);

  switch (task.recurrence.type) {
    case 'daily':
      return true;
    case 'weekdays':
      return workweekDays.includes(dow);
    case 'days_of_week':
      return task.recurrence.days.includes(dow);
    case 'one_time':
      return task.recurrence.date === dateStr;
    default:
      return false;
  }
}
