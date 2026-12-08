import { describe, expect, it } from 'vitest';
import { computeFamilyDaySnapshot, computeKidStats } from '../analytics';
import {
  Category,
  TaskCompletion,
  TaskDifficulty,
  TaskTemplate,
  UserProfile,
} from '../../types/models';

const categories: Category[] = [
  {
    id: 'gen',
    name: 'General',
    color: 'teal',
    icon: 'home',
    assignedKidId: null,
    sortOrder: 0,
    createdAt: 1,
    updatedAt: 1,
    deletedAt: null,
  },
  {
    id: 'k1_cat',
    name: 'Daniel',
    color: 'blue',
    icon: 'book-open',
    assignedKidId: 'k1',
    sortOrder: 1,
    createdAt: 1,
    updatedAt: 1,
    deletedAt: null,
  },
];

const makeTask = (
  id: string,
  title: string,
  categoryId: string,
  sortOrder: number,
  difficulty?: TaskDifficulty | null
): TaskTemplate => ({
  id,
  title,
  description: '',
  categoryId,
  difficulty,
  recurrence: { type: 'daily' },
  activeFrom: '2026-12-01',
  sortOrder,
  createdByUid: 'p1',
  createdAt: 1,
  updatedAt: 1,
  deletedAt: null,
});

const tasks: TaskTemplate[] = [
  makeTask('t_p', 'Brush teeth', 'k1_cat', 0),
  makeTask('t_g_easy', 'Feed dog', 'gen', 1, 'easy'),
  makeTask('t_g_med', 'Wipe table', 'gen', 2), // legacy untagged -> defaults to medium
  makeTask('t_g_hard', 'Empty dishwasher', 'gen', 3, 'hard'),
];

const kids: UserProfile[] = [
  {
    uid: 'k1',
    email: 'k1@test.local',
    displayName: 'Daniel',
    avatarId: 'dino',
    preferredLang: 'en',
    isSystemAdmin: false,
    householdId: 'h1',
    role: 'kid',
    createdAt: 1,
    updatedAt: 1,
    deletedAt: null,
  },
];

const makeComp = (
  date: string,
  taskId: string,
  categoryId: string,
  assignedKidId: string | null,
  options: {
    completedByUid?: string;
    markedByUid?: string;
    status?: 'completed' | 'undone';
    difficulty?: TaskDifficulty | null;
  } = {}
): TaskCompletion => ({
  id: `${date}_${taskId}`,
  taskId,
  categoryId,
  assignedKidId,
  difficulty: options.difficulty,
  date,
  status: options.status ?? 'completed',
  completedByUid: options.completedByUid ?? 'k1',
  markedByUid: options.markedByUid ?? options.completedByUid ?? 'k1',
  completedAt: 1,
  undoneAt: options.status === 'undone' ? 2 : null,
  undoneByUid: options.status === 'undone' ? 'k1' : null,
});

describe('analytics', () => {
  it('computes objective completion rates, daily breakdown, and Easy/Medium/Hard shared counts honoring snapshots (Review Focus #1)', () => {
    const completions: TaskCompletion[] = [
      makeComp('2026-12-01', 't_p', 'k1_cat', 'k1'),
      // t_g_hard currently has template difficulty 'hard', but completion was snapshotted as 'easy'
      makeComp('2026-12-01', 't_g_hard', 'gen', null, { difficulty: 'easy' }),
      // legacy untagged completion on untagged General task -> defaults to medium
      makeComp('2026-12-02', 't_g_med', 'gen', null, { markedByUid: 'p1' }),
      // snapshotted hard completion
      makeComp('2026-12-02', 't_g_hard', 'gen', null, { difficulty: 'hard' }),
      // undone personal task
      makeComp('2026-12-02', 't_p', 'k1_cat', 'k1', { status: 'undone' }),
    ];

    const stats = computeKidStats({
      kidUid: 'k1',
      dateRange: ['2026-12-01', '2026-12-02'],
      categories,
      tasks,
      completions,
      workweekDays: [0, 1, 2, 3, 4],
    });

    expect(stats.personalScheduled).toBe(2);
    expect(stats.personalCompleted).toBe(1);
    expect(stats.personalRatePct).toBe(50);
    expect(stats.generalCompletedCount).toBe(3);
    expect(stats.generalCompletedByDifficulty).toEqual({ easy: 1, medium: 1, hard: 1 });

    const snap = computeFamilyDaySnapshot({
      dateStr: '2026-12-01',
      kids,
      categories,
      tasks,
      completions,
      workweekDays: [0, 1, 2, 3, 4],
    });
    expect(snap.kids[0].personalCompletedCount).toBe(1);
    expect(snap.kids[0].personalTotalCount).toBe(1);
    expect(snap.kids[0].personalTasks[0].difficulty).toBeNull();
    expect(snap.generalCompletedCount).toBe(1);
    expect(snap.generalTotalCount).toBe(3);
    // Completed t_g_hard on 12-01 reflects its historical 'easy' snapshot
    expect(snap.generalTasks.find((g) => g.task.id === 't_g_hard')!.difficulty).toBe('easy');
    // Uncompleted t_g_med reflects fallback 'medium'
    expect(snap.generalTasks.find((g) => g.task.id === 't_g_med')!.difficulty).toBe('medium');
    expect(snap.generalTasks.find((g) => g.task.id === 't_g_easy')!.difficulty).toBe('easy');
  });

  it('unlocks celebration in family day snapshot when all remaining general tasks are on difficulty cooldown and keeps locked when higher tier remains open', () => {
    const easyOnlyTasks = [
      makeTask('t_p', 'Brush teeth', 'k1_cat', 0),
      makeTask('t_g_easy1', 'Feed dog', 'gen', 1, 'easy'),
      makeTask('t_g_easy2', 'Water plants', 'gen', 2, 'easy'),
    ];
    const completions: TaskCompletion[] = [
      makeComp('2026-12-01', 't_g_easy1', 'gen', null, { difficulty: 'easy' }),
      makeComp('2026-12-02', 't_g_easy2', 'gen', null, { difficulty: 'easy' }),
      makeComp('2026-12-03', 't_p', 'k1_cat', 'k1'),
    ];

    const defaultSnap = computeFamilyDaySnapshot({
      dateStr: '2026-12-03',
      kids,
      categories,
      tasks: easyOnlyTasks,
      completions,
      workweekDays: [0, 1, 2, 3, 4],
    });
    expect(defaultSnap.kids[0].celebrationUnlocked).toBe(true);

    const unlimitedSnap = computeFamilyDaySnapshot({
      dateStr: '2026-12-03',
      kids,
      categories,
      tasks: easyOnlyTasks,
      completions,
      workweekDays: [0, 1, 2, 3, 4],
      difficultyCooldownLimits: { easy: 0, medium: 3, hard: 0 },
    });
    expect(unlimitedSnap.kids[0].celebrationUnlocked).toBe(false);

    // If an unlocked Medium task also exists, celebration stays locked
    const withMedSnap = computeFamilyDaySnapshot({
      dateStr: '2026-12-03',
      kids,
      categories,
      tasks: [...easyOnlyTasks, makeTask('t_g_med', 'Vacuum', 'gen', 3, 'medium')],
      completions,
      workweekDays: [0, 1, 2, 3, 4],
    });
    expect(withMedSnap.kids[0].celebrationUnlocked).toBe(false);
  });
});
