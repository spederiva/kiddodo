import { describe, expect, it } from 'vitest';
import { computeFamilyDaySnapshot, computeKidStats } from '../analytics';
import { Category, TaskCompletion, TaskTemplate, UserProfile } from '../../types/models';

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

const tasks: TaskTemplate[] = [
  {
    id: 't_p',
    title: 'Brush teeth',
    description: '',
    categoryId: 'k1_cat',
    recurrence: { type: 'daily' },
    activeFrom: '2026-12-01',
    sortOrder: 0,
    createdByUid: 'p1',
    createdAt: 1,
    updatedAt: 1,
    deletedAt: null,
  },
  {
    id: 't_g',
    title: 'Empty dishwasher',
    description: '',
    categoryId: 'gen',
    recurrence: { type: 'daily' },
    activeFrom: '2026-12-01',
    sortOrder: 1,
    createdByUid: 'p1',
    createdAt: 1,
    updatedAt: 1,
    deletedAt: null,
  },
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

describe('analytics', () => {
  it('computes objective completion rates and daily breakdown across a date range', () => {
    const completions: TaskCompletion[] = [
      {
        id: '2026-12-01_t_p',
        taskId: 't_p',
        categoryId: 'k1_cat',
        assignedKidId: 'k1',
        date: '2026-12-01',
        status: 'completed',
        completedByUid: 'k1',
        markedByUid: 'k1',
        completedAt: 1,
        undoneAt: null,
        undoneByUid: null,
      },
      {
        id: '2026-12-02_t_g',
        taskId: 't_g',
        categoryId: 'gen',
        assignedKidId: null,
        date: '2026-12-02',
        status: 'completed',
        completedByUid: 'k1',
        markedByUid: 'p1', // manager retroactive fix
        completedAt: 2,
        undoneAt: null,
        undoneByUid: null,
      },
      {
        id: '2026-12-02_t_p',
        taskId: 't_p',
        categoryId: 'k1_cat',
        assignedKidId: 'k1',
        date: '2026-12-02',
        status: 'undone',
        completedByUid: 'k1',
        markedByUid: 'k1',
        completedAt: 2,
        undoneAt: 3,
        undoneByUid: 'k1',
      },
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
    expect(stats.generalCompletedCount).toBe(1);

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
    expect(snap.generalCompletedCount).toBe(0);
    expect(snap.generalTotalCount).toBe(1);
  });

  it('unlocks celebration in family day snapshot when all remaining general tasks are on cooldown', () => {
    const completions: TaskCompletion[] = [
      {
        id: '2026-12-01_t_g',
        taskId: 't_g',
        categoryId: 'gen',
        assignedKidId: null,
        date: '2026-12-01',
        status: 'completed',
        completedByUid: 'k1',
        markedByUid: 'k1',
        completedAt: 1,
        undoneAt: null,
        undoneByUid: null,
      },
      {
        id: '2026-12-02_t_g',
        taskId: 't_g',
        categoryId: 'gen',
        assignedKidId: null,
        date: '2026-12-02',
        status: 'completed',
        completedByUid: 'k1',
        markedByUid: 'k1',
        completedAt: 2,
        undoneAt: null,
        undoneByUid: null,
      },
      {
        id: '2026-12-03_t_g',
        taskId: 't_g',
        categoryId: 'gen',
        assignedKidId: null,
        date: '2026-12-03',
        status: 'completed',
        completedByUid: 'k1',
        markedByUid: 'k1',
        completedAt: 3,
        undoneAt: null,
        undoneByUid: null,
      },
      {
        id: '2026-12-04_t_p',
        taskId: 't_p',
        categoryId: 'k1_cat',
        assignedKidId: 'k1',
        date: '2026-12-04',
        status: 'completed',
        completedByUid: 'k1',
        markedByUid: 'k1',
        completedAt: 4,
        undoneAt: null,
        undoneByUid: null,
      },
    ];

    const defaultSnap = computeFamilyDaySnapshot({
      dateStr: '2026-12-04',
      kids,
      categories,
      tasks,
      completions,
      workweekDays: [0, 1, 2, 3, 4],
    });
    expect(defaultSnap.kids[0].celebrationUnlocked).toBe(true);

    const unlimitedSnap = computeFamilyDaySnapshot({
      dateStr: '2026-12-04',
      kids,
      categories,
      tasks,
      completions,
      workweekDays: [0, 1, 2, 3, 4],
      maxConsecutiveTaskDays: 0,
    });
    expect(unlimitedSnap.kids[0].celebrationUnlocked).toBe(false);
  });
});
