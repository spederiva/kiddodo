import { describe, expect, it } from 'vitest';
import { isCelebrationUnlocked } from '../celebration';
import { TaskCompletion, TaskTemplate } from '../../types/models';

const makeTask = (id: string, categoryId: string): TaskTemplate => ({
  id,
  title: id,
  description: '',
  categoryId,
  recurrence: { type: 'daily' },
  activeFrom: '2026-12-01',
  sortOrder: 0,
  createdByUid: 'p1',
  createdAt: 1,
  updatedAt: 1,
  deletedAt: null,
});

const makeCompletion = (taskId: string, completedByUid: string): TaskCompletion => ({
  id: `2026-12-03_${taskId}`,
  taskId,
  categoryId: 'cat',
  assignedKidId: null,
  date: '2026-12-03',
  status: 'completed',
  completedByUid,
  markedByUid: completedByUid,
  completedAt: 100,
  undoneAt: null,
  undoneByUid: null,
});

describe('isCelebrationUnlocked', () => {
  const personal = [makeTask('p1', 'c_k1')];
  const general = [makeTask('g1', 'c_gen'), makeTask('g2', 'c_gen')];

  it('returns false when no tasks are scheduled', () => {
    expect(
      isCelebrationUnlocked({ personalTasks: [], generalTasks: [], completions: [], kidUid: 'k1' })
    ).toBe(false);
  });

  it('returns false when personal tasks are incomplete even if general tasks are done', () => {
    expect(
      isCelebrationUnlocked({
        personalTasks: personal,
        generalTasks: general,
        completions: [makeCompletion('g1', 'k1')],
        kidUid: 'k1',
      })
    ).toBe(false);
  });

  it('returns false when personal tasks are done but kid has 0 general completions while general tasks remain', () => {
    expect(
      isCelebrationUnlocked({
        personalTasks: personal,
        generalTasks: general,
        completions: [makeCompletion('p1', 'k1'), makeCompletion('g1', 'k2')],
        kidUid: 'k1',
      })
    ).toBe(false);
  });

  it('returns true when personal tasks are done and kid completed >= 1 general task', () => {
    expect(
      isCelebrationUnlocked({
        personalTasks: personal,
        generalTasks: general,
        completions: [makeCompletion('p1', 'k1'), makeCompletion('g1', 'k1')],
        kidUid: 'k1',
      })
    ).toBe(true);
  });

  it('returns true when personal tasks are done and 0 general tasks exist', () => {
    expect(
      isCelebrationUnlocked({
        personalTasks: personal,
        generalTasks: [],
        completions: [makeCompletion('p1', 'k1')],
        kidUid: 'k1',
      })
    ).toBe(true);
  });

  it('returns true when personal tasks are done and siblings already finished all general tasks', () => {
    expect(
      isCelebrationUnlocked({
        personalTasks: personal,
        generalTasks: general,
        completions: [
          makeCompletion('p1', 'k1'),
          makeCompletion('g1', 'k2'),
          makeCompletion('g2', 'k2'),
        ],
        kidUid: 'k1',
      })
    ).toBe(true);
  });

  it('returns true when personal tasks are done and all remaining uncompleted general tasks are cooldown-locked', () => {
    expect(
      isCelebrationUnlocked({
        personalTasks: personal,
        generalTasks: general,
        completions: [makeCompletion('p1', 'k1'), makeCompletion('g1', 'k2')],
        kidUid: 'k1',
        lockedGeneralTaskIds: new Set(['g2']),
      })
    ).toBe(true);
  });

  it('returns false when one general task is cooldown-locked but another unlocked general task remains', () => {
    expect(
      isCelebrationUnlocked({
        personalTasks: personal,
        generalTasks: general,
        completions: [makeCompletion('p1', 'k1')],
        kidUid: 'k1',
        lockedGeneralTaskIds: new Set(['g1']),
      })
    ).toBe(false);
  });
});
