import { describe, expect, it } from 'vitest';
import { isTaskScheduledForDate } from '../recurrence';
import { Category, TaskTemplate } from '../../types/models';

const baseTask: TaskTemplate = {
  id: 't1',
  title: 'Make bed',
  description: '',
  categoryId: 'c1',
  recurrence: { type: 'daily' },
  activeFrom: '2026-12-01',
  sortOrder: 0,
  createdByUid: 'p1',
  createdAt: 1,
  updatedAt: 1,
  deletedAt: null,
};

describe('isTaskScheduledForDate', () => {
  it('respects activeFrom boundary', () => {
    expect(isTaskScheduledForDate(baseTask, '2026-11-30', [0, 1, 2, 3, 4])).toBe(false);
    expect(isTaskScheduledForDate(baseTask, '2026-12-01', [0, 1, 2, 3, 4])).toBe(true);
  });

  it('respects soft-delete cutoff on task and category', () => {
    const deletedAt = Date.UTC(2026, 11, 3, 10, 0, 0); // 2026-12-03
    const deletedTask = { ...baseTask, deletedAt };
    expect(isTaskScheduledForDate(deletedTask, '2026-12-02', [0, 1, 2, 3, 4], undefined, 'UTC')).toBe(
      true
    );
    expect(isTaskScheduledForDate(deletedTask, '2026-12-03', [0, 1, 2, 3, 4], undefined, 'UTC')).toBe(
      false
    );

    const deletedCat: Category = {
      id: 'c1',
      name: 'Cat',
      color: 'blue',
      icon: 'home',
      assignedKidId: null,
      sortOrder: 0,
      createdAt: 1,
      updatedAt: 1,
      deletedAt,
    };
    expect(isTaskScheduledForDate(baseTask, '2026-12-03', [0, 1, 2, 3, 4], deletedCat, 'UTC')).toBe(
      false
    );
  });

  it('evaluates weekdays using household configurable workweekDays', () => {
    const weekdayTask: TaskTemplate = { ...baseTask, recurrence: { type: 'weekdays' } };
    // 2026-12-06 is Sunday (0), 2026-12-11 is Friday (5)
    const israelWeek = [0, 1, 2, 3, 4]; // Sun-Thu
    const intlWeek = [1, 2, 3, 4, 5]; // Mon-Fri

    expect(isTaskScheduledForDate(weekdayTask, '2026-12-06', israelWeek)).toBe(true);
    expect(isTaskScheduledForDate(weekdayTask, '2026-12-11', israelWeek)).toBe(false);

    expect(isTaskScheduledForDate(weekdayTask, '2026-12-06', intlWeek)).toBe(false);
    expect(isTaskScheduledForDate(weekdayTask, '2026-12-11', intlWeek)).toBe(true);
  });

  it('evaluates specific days_of_week and one_time', () => {
    const specificTask: TaskTemplate = {
      ...baseTask,
      recurrence: { type: 'days_of_week', days: [2, 4] }, // Tue & Thu
    };
    // 2026-12-03 is Thursday (4), 2026-12-04 is Friday (5)
    expect(isTaskScheduledForDate(specificTask, '2026-12-03', [0, 1, 2, 3, 4])).toBe(true);
    expect(isTaskScheduledForDate(specificTask, '2026-12-04', [0, 1, 2, 3, 4])).toBe(false);

    const oneTimeTask: TaskTemplate = {
      ...baseTask,
      recurrence: { type: 'one_time', date: '2026-12-05' },
    };
    expect(isTaskScheduledForDate(oneTimeTask, '2026-12-05', [0, 1, 2, 3, 4])).toBe(true);
    expect(isTaskScheduledForDate(oneTimeTask, '2026-12-06', [0, 1, 2, 3, 4])).toBe(false);
  });
});
