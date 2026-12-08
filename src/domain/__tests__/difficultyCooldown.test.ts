import { describe, expect, it } from 'vitest';
import { TaskCompletion, TaskDifficulty } from '../../types/models';
import {
  DEFAULT_DIFFICULTY_COOLDOWN_LIMITS,
  DEFAULT_TASK_DIFFICULTY,
  DIFFICULTY_COOLDOWN_UPPER_BOUND,
  TASK_DIFFICULTIES,
  countPriorConsecutiveDifficultyDays,
  getHigherDifficulties,
  getLookbackStartDate,
  getMaxCooldownLookbackDays,
  isDifficultyOnCooldown,
  resolveCompletionDifficulty,
  resolveDifficultyCooldownLimits,
  resolveTaskDifficulty,
} from '../difficultyCooldown';

const makeCompletion = (
  date: string,
  taskId: string,
  completedByUid: string,
  options: {
    difficulty?: TaskDifficulty | null;
    assignedKidId?: string | null;
    status?: 'completed' | 'undone';
  } = {}
): TaskCompletion => ({
  id: `${date}_${taskId}`,
  taskId,
  categoryId: options.assignedKidId ? 'c_personal' : 'c_gen',
  assignedKidId: options.assignedKidId ?? null,
  difficulty: options.difficulty,
  date,
  status: options.status ?? 'completed',
  completedByUid,
  markedByUid: completedByUid,
  completedAt: 100,
  undoneAt: options.status === 'undone' ? 200 : null,
  undoneByUid: options.status === 'undone' ? completedByUid : null,
});

describe('resolveTaskDifficulty & resolveCompletionDifficulty', () => {
  it('defaults missing/null task difficulty to medium and preserves valid tiers', () => {
    expect(DEFAULT_TASK_DIFFICULTY).toBe('medium');
    expect(TASK_DIFFICULTIES).toEqual(['easy', 'medium', 'hard']);
    expect(resolveTaskDifficulty(undefined)).toBe('medium');
    expect(resolveTaskDifficulty(null)).toBe('medium');
    expect(resolveTaskDifficulty('easy')).toBe('easy');
    expect(resolveTaskDifficulty('medium')).toBe('medium');
    expect(resolveTaskDifficulty('hard')).toBe('hard');
  });

  it('prefers snapshotted completion.difficulty over mutated template difficulty (Review Focus #1)', () => {
    const tasksById = new Map([['t1', { difficulty: 'hard' as const }]]);
    expect(resolveCompletionDifficulty({ taskId: 't1', difficulty: 'easy' }, tasksById)).toBe(
      'easy'
    );
  });

  it('falls back to template difficulty when completion.difficulty is missing, and to medium if template is purged/untagged (Review Focus #2)', () => {
    const tasksById = new Map<string, { difficulty?: TaskDifficulty | null }>([
      ['t_easy', { difficulty: 'easy' }],
      ['t_untagged', { difficulty: undefined }],
      ['t_null', { difficulty: null }],
    ]);
    expect(resolveCompletionDifficulty({ taskId: 't_easy' }, tasksById)).toBe('easy');
    expect(resolveCompletionDifficulty({ taskId: 't_untagged' }, tasksById)).toBe('medium');
    expect(resolveCompletionDifficulty({ taskId: 't_null' }, tasksById)).toBe('medium');
    expect(resolveCompletionDifficulty({ taskId: 't_purged' }, tasksById)).toBe('medium');
  });
});

describe('resolveDifficultyCooldownLimits & lookback helpers', () => {
  it('defaults to { easy: 2, medium: 3, hard: 0 } and clamps each tier independently to 0..30', () => {
    expect(DEFAULT_DIFFICULTY_COOLDOWN_LIMITS).toEqual({ easy: 2, medium: 3, hard: 0 });
    expect(DIFFICULTY_COOLDOWN_UPPER_BOUND).toBe(30);
    expect(resolveDifficultyCooldownLimits(undefined)).toEqual({ easy: 2, medium: 3, hard: 0 });
    expect(resolveDifficultyCooldownLimits(null)).toEqual({ easy: 2, medium: 3, hard: 0 });
    expect(
      resolveDifficultyCooldownLimits({ easy: -2, medium: 45.9, hard: Number.NaN })
    ).toEqual({
      easy: 0,
      medium: 30,
      hard: 0,
    });
    expect(resolveDifficultyCooldownLimits({ easy: 1.8 })).toEqual({
      easy: 1,
      medium: 3,
      hard: 0,
    });
    expect(getMaxCooldownLookbackDays({ easy: 2, medium: 5, hard: 0 })).toBe(5);
    expect(getLookbackStartDate('2026-03-02', { easy: 2, medium: 3, hard: 0 })).toBe('2026-02-27');
    expect(getLookbackStartDate('2026-01-02', { easy: 2, medium: 3, hard: 0 })).toBe('2025-12-30');
    expect(getLookbackStartDate('2026-03-02', { easy: 0, medium: 0, hard: 0 })).toBe('2026-03-02');
  });
});

describe('isDifficultyOnCooldown', () => {
  it('closes the Easy Chore Loophole: rotating across different Easy tasks on Day 1 and Day 2 locks all Easy tasks on Day 3 while Medium/Hard stay open', () => {
    const completions = [
      makeCompletion('2026-12-01', 't_dog', 'k1', { difficulty: 'easy' }),
      makeCompletion('2026-12-02', 't_plants', 'k1', { difficulty: 'easy' }),
    ];

    expect(
      isDifficultyOnCooldown({
        difficulty: 'easy',
        isGeneral: true,
        kidUid: 'k1',
        dateStr: '2026-12-03',
        completions,
      })
    ).toEqual({ isLocked: true, priorConsecutiveDays: 2, limit: 2 });

    expect(
      isDifficultyOnCooldown({
        difficulty: 'medium',
        isGeneral: true,
        kidUid: 'k1',
        dateStr: '2026-12-03',
        completions,
      })
    ).toEqual({ isLocked: false, priorConsecutiveDays: 0, limit: 3 });

    expect(
      isDifficultyOnCooldown({
        difficulty: 'hard',
        isGeneral: true,
        kidUid: 'k1',
        dateStr: '2026-12-03',
        completions,
      })
    ).toEqual({ isLocked: false, priorConsecutiveDays: 0, limit: 0 });
  });

  it('counts multiple same-day completions of the same difficulty as 1 calendar day', () => {
    const completions = [
      makeCompletion('2026-12-02', 't_dog', 'k1', { difficulty: 'easy' }),
      makeCompletion('2026-12-02', 't_plants', 'k1', { difficulty: 'easy' }),
      makeCompletion('2026-12-02', 't_table', 'k1', { difficulty: 'easy' }),
    ];

    expect(
      isDifficultyOnCooldown({
        difficulty: 'easy',
        isGeneral: true,
        kidUid: 'k1',
        dateStr: '2026-12-03',
        completions,
      })
    ).toEqual({ isLocked: false, priorConsecutiveDays: 1, limit: 2 });
  });

  it('resets streak on Day 4 after resting Day 3, on sibling completion, or on undone completion', () => {
    const restingDayGap = [
      makeCompletion('2026-12-01', 't_dog', 'k1', { difficulty: 'easy' }),
      makeCompletion('2026-12-02', 't_plants', 'k1', { difficulty: 'easy' }),
    ];
    expect(
      isDifficultyOnCooldown({
        difficulty: 'easy',
        isGeneral: true,
        kidUid: 'k1',
        dateStr: '2026-12-04',
        completions: restingDayGap,
      })
    ).toEqual({ isLocked: false, priorConsecutiveDays: 0, limit: 2 });

    const siblingOnDay2 = [
      makeCompletion('2026-12-01', 't_dog', 'k1', { difficulty: 'easy' }),
      makeCompletion('2026-12-02', 't_plants', 'k2', { difficulty: 'easy' }),
    ];
    expect(
      isDifficultyOnCooldown({
        difficulty: 'easy',
        isGeneral: true,
        kidUid: 'k1',
        dateStr: '2026-12-03',
        completions: siblingOnDay2,
      })
    ).toEqual({ isLocked: false, priorConsecutiveDays: 0, limit: 2 });

    const undoneOnDay2 = [
      makeCompletion('2026-12-01', 't_dog', 'k1', { difficulty: 'easy' }),
      makeCompletion('2026-12-02', 't_plants', 'k1', { difficulty: 'easy', status: 'undone' }),
    ];
    expect(
      isDifficultyOnCooldown({
        difficulty: 'easy',
        isGeneral: true,
        kidUid: 'k1',
        dateStr: '2026-12-03',
        completions: undoneOnDay2,
      })
    ).toEqual({ isLocked: false, priorConsecutiveDays: 0, limit: 2 });
  });

  it('never locks when limit is 0 (default Hard) or when task is personal (isGeneral: false)', () => {
    const hardStreak = [
      makeCompletion('2026-12-01', 't_dish', 'k1', { difficulty: 'hard' }),
      makeCompletion('2026-12-02', 't_dish', 'k1', { difficulty: 'hard' }),
      makeCompletion('2026-12-03', 't_dish', 'k1', { difficulty: 'hard' }),
      makeCompletion('2026-12-04', 't_dish', 'k1', { difficulty: 'hard' }),
      makeCompletion('2026-12-05', 't_dish', 'k1', { difficulty: 'hard' }),
    ];
    expect(
      isDifficultyOnCooldown({
        difficulty: 'hard',
        isGeneral: true,
        kidUid: 'k1',
        dateStr: '2026-12-06',
        completions: hardStreak,
      })
    ).toEqual({ isLocked: false, priorConsecutiveDays: 0, limit: 0 });

    const personalCompletions = [
      makeCompletion('2026-12-01', 't_bed', 'k1', { assignedKidId: 'k1', difficulty: 'easy' }),
      makeCompletion('2026-12-02', 't_bed', 'k1', { assignedKidId: 'k1', difficulty: 'easy' }),
    ];
    expect(
      countPriorConsecutiveDifficultyDays({
        difficulty: 'easy',
        kidUid: 'k1',
        dateStr: '2026-12-03',
        completions: personalCompletions,
        maxDaysToCheck: 2,
      })
    ).toBe(0);

    expect(
      isDifficultyOnCooldown({
        difficulty: 'easy',
        isGeneral: false,
        kidUid: 'k1',
        dateStr: '2026-12-03',
        completions: [
          makeCompletion('2026-12-01', 't_dog', 'k1', { difficulty: 'easy' }),
          makeCompletion('2026-12-02', 't_plants', 'k1', { difficulty: 'easy' }),
        ],
      })
    ).toEqual({ isLocked: false, priorConsecutiveDays: 0, limit: 0 });
  });

  it('uses snapshotted completion.difficulty so editing a template from easy to hard does not break or shift prior easy streak (Review Focus #1)', () => {
    const completions = [
      makeCompletion('2026-12-01', 't1', 'k1', { difficulty: 'easy' }),
      makeCompletion('2026-12-02', 't1', 'k1', { difficulty: 'easy' }),
    ];
    const tasksById = new Map([['t1', { difficulty: 'hard' as const }]]);

    expect(
      isDifficultyOnCooldown({
        difficulty: 'easy',
        isGeneral: true,
        kidUid: 'k1',
        dateStr: '2026-12-03',
        completions,
        tasksById,
      })
    ).toEqual({ isLocked: true, priorConsecutiveDays: 2, limit: 2 });

    expect(
      isDifficultyOnCooldown({
        difficulty: 'hard',
        isGeneral: true,
        kidUid: 'k1',
        dateStr: '2026-12-03',
        completions,
        tasksById,
        difficultyCooldownLimits: { easy: 2, medium: 3, hard: 2 },
      })
    ).toEqual({ isLocked: false, priorConsecutiveDays: 0, limit: 2 });
  });

  it('returns ordered higher difficulties via getHigherDifficulties', () => {
    expect(getHigherDifficulties('easy')).toEqual(['medium', 'hard']);
    expect(getHigherDifficulties('medium')).toEqual(['hard']);
    expect(getHigherDifficulties('hard')).toEqual([]);
  });
});
