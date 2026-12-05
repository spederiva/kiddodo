import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MAX_CONSECUTIVE_TASK_DAYS,
  MAX_CONSECUTIVE_TASK_DAYS_UPPER_BOUND,
  countPriorConsecutiveDays,
  getLookbackStartDate,
  isTaskOnConsecutiveCooldown,
  resolveMaxConsecutiveTaskDays,
} from '../consecutiveLimit';
import { TaskCompletion } from '../../types/models';

const makeComp = (
  date: string,
  taskId: string,
  completedByUid: string,
  status: 'completed' | 'undone' = 'completed'
): TaskCompletion => ({
  id: `${date}_${taskId}`,
  taskId,
  categoryId: 'gen',
  assignedKidId: null,
  date,
  status,
  completedByUid,
  markedByUid: completedByUid,
  completedAt: 100,
  undoneAt: status === 'undone' ? 200 : null,
  undoneByUid: status === 'undone' ? completedByUid : null,
});

describe('resolveMaxConsecutiveTaskDays', () => {
  it('defaults missing/null/NaN values to 3 and clamps to [0, 30]', () => {
    expect(DEFAULT_MAX_CONSECUTIVE_TASK_DAYS).toBe(3);
    expect(MAX_CONSECUTIVE_TASK_DAYS_UPPER_BOUND).toBe(30);
    expect(resolveMaxConsecutiveTaskDays(undefined)).toBe(3);
    expect(resolveMaxConsecutiveTaskDays(null)).toBe(3);
    expect(resolveMaxConsecutiveTaskDays(Number.NaN)).toBe(3);
    expect(resolveMaxConsecutiveTaskDays(0)).toBe(0);
    expect(resolveMaxConsecutiveTaskDays(-4)).toBe(0);
    expect(resolveMaxConsecutiveTaskDays(4.9)).toBe(4);
    expect(resolveMaxConsecutiveTaskDays(50)).toBe(30);
  });
});

describe('getLookbackStartDate', () => {
  it('shifts across month, year, and leap-year boundaries and returns dateStr for 0', () => {
    expect(getLookbackStartDate('2026-12-05', 0)).toBe('2026-12-05');
    expect(getLookbackStartDate('2025-01-01', 3)).toBe('2024-12-29');
    expect(getLookbackStartDate('2024-03-01', 3)).toBe('2024-02-27');
  });
});

describe('isTaskOnConsecutiveCooldown', () => {
  it('follows the exact 5-day lifecycle for default limit 3', () => {
    const c1 = makeComp('2026-12-01', 't1', 'k1');
    const c2 = makeComp('2026-12-02', 't1', 'k1');
    const c3 = makeComp('2026-12-03', 't1', 'k1');

    expect(
      isTaskOnConsecutiveCooldown({
        taskId: 't1',
        isGeneral: true,
        kidUid: 'k1',
        dateStr: '2026-12-01',
        completions: [],
      })
    ).toEqual({ isLocked: false, priorConsecutiveDays: 0, limit: 3 });

    expect(
      isTaskOnConsecutiveCooldown({
        taskId: 't1',
        isGeneral: true,
        kidUid: 'k1',
        dateStr: '2026-12-03',
        completions: [c1, c2],
      })
    ).toEqual({ isLocked: false, priorConsecutiveDays: 2, limit: 3 });

    expect(
      isTaskOnConsecutiveCooldown({
        taskId: 't1',
        isGeneral: true,
        kidUid: 'k1',
        dateStr: '2026-12-04',
        completions: [c1, c2, c3],
      })
    ).toEqual({ isLocked: true, priorConsecutiveDays: 3, limit: 3 });

    // Day 5: gap on Day 4 resets streak to 0
    expect(
      isTaskOnConsecutiveCooldown({
        taskId: 't1',
        isGeneral: true,
        kidUid: 'k1',
        dateStr: '2026-12-05',
        completions: [c1, c2, c3],
      })
    ).toEqual({ isLocked: false, priorConsecutiveDays: 0, limit: 3 });
  });

  it('never locks personal tasks or when limit is 0', () => {
    const comps = [
      makeComp('2026-12-01', 't1', 'k1'),
      makeComp('2026-12-02', 't1', 'k1'),
      makeComp('2026-12-03', 't1', 'k1'),
    ];
    expect(
      isTaskOnConsecutiveCooldown({
        taskId: 't1',
        isGeneral: false,
        kidUid: 'k1',
        dateStr: '2026-12-04',
        completions: comps,
      }).isLocked
    ).toBe(false);
    expect(
      isTaskOnConsecutiveCooldown({
        taskId: 't1',
        isGeneral: true,
        kidUid: 'k1',
        dateStr: '2026-12-04',
        completions: comps,
        maxConsecutiveTaskDays: 0,
      })
    ).toEqual({ isLocked: false, priorConsecutiveDays: 0, limit: 0 });
  });

  it('breaks streak on undone completion, sibling completion, or weekend gap, and respects custom limits', () => {
    // Undone on Day 2 breaks streak
    expect(
      countPriorConsecutiveDays({
        taskId: 't1',
        kidUid: 'k1',
        dateStr: '2026-12-04',
        completions: [
          makeComp('2026-12-01', 't1', 'k1'),
          makeComp('2026-12-02', 't1', 'k1', 'undone'),
          makeComp('2026-12-03', 't1', 'k1'),
        ],
        maxDaysToCheck: 3,
      })
    ).toBe(1);

    // Sibling on Day 2 breaks k1 streak
    expect(
      countPriorConsecutiveDays({
        taskId: 't1',
        kidUid: 'k1',
        dateStr: '2026-12-04',
        completions: [
          makeComp('2026-12-01', 't1', 'k1'),
          makeComp('2026-12-02', 't1', 'k2'),
          makeComp('2026-12-03', 't1', 'k1'),
        ],
        maxDaysToCheck: 3,
      })
    ).toBe(1);

    // Weekend gap (Wed/Thu/Fri -> Mon) resets calendar streak
    expect(
      isTaskOnConsecutiveCooldown({
        taskId: 't1',
        isGeneral: true,
        kidUid: 'k1',
        dateStr: '2026-12-07', // Monday
        completions: [
          makeComp('2026-12-02', 't1', 'k1'),
          makeComp('2026-12-03', 't1', 'k1'),
          makeComp('2026-12-04', 't1', 'k1'),
        ],
        maxConsecutiveTaskDays: 3,
      }).isLocked
    ).toBe(false);

    // Custom limit 1 locks after 1 prior day; custom limit 2 unlocks after 1, locks after 2
    expect(
      isTaskOnConsecutiveCooldown({
        taskId: 't1',
        isGeneral: true,
        kidUid: 'k1',
        dateStr: '2026-12-02',
        completions: [makeComp('2026-12-01', 't1', 'k1')],
        maxConsecutiveTaskDays: 1,
      }).isLocked
    ).toBe(true);
    expect(
      isTaskOnConsecutiveCooldown({
        taskId: 't1',
        isGeneral: true,
        kidUid: 'k1',
        dateStr: '2026-12-02',
        completions: [makeComp('2026-12-01', 't1', 'k1')],
        maxConsecutiveTaskDays: 2,
      }).isLocked
    ).toBe(false);

    // Year boundary streak count (Dec 29, 30, 31 -> Jan 1 locked)
    expect(
      isTaskOnConsecutiveCooldown({
        taskId: 't1',
        isGeneral: true,
        kidUid: 'k1',
        dateStr: '2025-01-01',
        completions: [
          makeComp('2024-12-29', 't1', 'k1'),
          makeComp('2024-12-30', 't1', 'k1'),
          makeComp('2024-12-31', 't1', 'k1'),
        ],
        maxConsecutiveTaskDays: 3,
      })
    ).toEqual({ isLocked: true, priorConsecutiveDays: 3, limit: 3 });
  });
});
