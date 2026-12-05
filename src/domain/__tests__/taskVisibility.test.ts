import { describe, expect, it } from 'vitest';
import { buildKidDayView } from '../taskVisibility';
import { Category, TaskCompletion, TaskTemplate } from '../../types/models';

const categories: Category[] = [
  {
    id: 'gen',
    name: 'Household',
    color: 'teal',
    icon: 'home',
    assignedKidId: null,
    sortOrder: 0,
    createdAt: 1,
    updatedAt: 1,
    deletedAt: null,
  },
  {
    id: 'k1cat',
    name: 'Daniel',
    color: 'blue',
    icon: 'book-open',
    assignedKidId: 'kid1',
    sortOrder: 1,
    createdAt: 1,
    updatedAt: 1,
    deletedAt: null,
  },
  {
    id: 'k2cat',
    name: 'Maya',
    color: 'pink',
    icon: 'sparkles',
    assignedKidId: 'kid2',
    sortOrder: 2,
    createdAt: 1,
    updatedAt: 1,
    deletedAt: null,
  },
];

const tasks: TaskTemplate[] = [
  {
    id: 't_gen',
    title: 'Feed dog',
    description: '',
    categoryId: 'gen',
    recurrence: { type: 'daily' },
    activeFrom: '2026-12-01',
    sortOrder: 0,
    createdByUid: 'p1',
    createdAt: 1,
    updatedAt: 1,
    deletedAt: null,
  },
  {
    id: 't_k1',
    title: 'Daniel homework',
    description: '',
    categoryId: 'k1cat',
    recurrence: { type: 'daily' },
    activeFrom: '2026-12-01',
    sortOrder: 1,
    createdByUid: 'p1',
    createdAt: 1,
    updatedAt: 1,
    deletedAt: null,
  },
  {
    id: 't_k2',
    title: 'Maya piano',
    description: '',
    categoryId: 'k2cat',
    recurrence: { type: 'daily' },
    activeFrom: '2026-12-01',
    sortOrder: 2,
    createdByUid: 'p1',
    createdAt: 1,
    updatedAt: 1,
    deletedAt: null,
  },
];

describe('buildKidDayView', () => {
  it('shows only personal + general tasks to each kid', () => {
    const view = buildKidDayView({
      kidUid: 'kid1',
      viewerUid: 'kid1',
      viewerRole: 'kid',
      dateStr: '2026-12-03',
      categories,
      tasks,
      completions: [],
      workweekDays: [0, 1, 2, 3, 4],
    });

    expect(view.activePersonal.map((i) => i.task.id)).toEqual(['t_k1']);
    expect(view.activeGeneral.map((i) => i.task.id)).toEqual(['t_gen']);
    expect(view.completedToday).toHaveLength(0);
  });

  it('hides completed general task from other kids active list and restricts Undo', () => {
    const completions: TaskCompletion[] = [
      {
        id: '2026-12-03_t_gen',
        taskId: 't_gen',
        categoryId: 'gen',
        assignedKidId: null,
        date: '2026-12-03',
        status: 'completed',
        completedByUid: 'kid1',
        markedByUid: 'kid1',
        completedAt: 1000,
        undoneAt: null,
        undoneByUid: null,
      },
    ];

    const kid2View = buildKidDayView({
      kidUid: 'kid2',
      viewerUid: 'kid2',
      viewerRole: 'kid',
      dateStr: '2026-12-03',
      categories,
      tasks,
      completions,
      workweekDays: [0, 1, 2, 3, 4],
    });

    expect(kid2View.activeGeneral).toHaveLength(0);
    expect(kid2View.completedToday).toHaveLength(1);
    expect(kid2View.completedToday[0].canUndo).toBe(false);

    const kid1View = buildKidDayView({
      kidUid: 'kid1',
      viewerUid: 'kid1',
      viewerRole: 'kid',
      dateStr: '2026-12-03',
      categories,
      tasks,
      completions,
      workweekDays: [0, 1, 2, 3, 4],
    });
    expect(kid1View.completedToday[0].canUndo).toBe(true);

    const managerView = buildKidDayView({
      kidUid: 'kid2',
      viewerUid: 'p1',
      viewerRole: 'home_manager',
      dateStr: '2026-12-03',
      categories,
      tasks,
      completions,
      workweekDays: [0, 1, 2, 3, 4],
    });
    expect(managerView.completedToday[0].canUndo).toBe(true);
  });

  it('locks General task for kid after 3 consecutive days while allowing sibling, manager override, personal tasks, and celebration', () => {
    const makePrior = (date: string, taskId: string, catId: string, assignedKidId: string | null): TaskCompletion => ({
      id: `${date}_${taskId}`,
      taskId,
      categoryId: catId,
      assignedKidId,
      date,
      status: 'completed',
      completedByUid: 'kid1',
      markedByUid: 'kid1',
      completedAt: 1000,
      undoneAt: null,
      undoneByUid: null,
    });

    const priorCompletions: TaskCompletion[] = [
      makePrior('2026-12-01', 't_gen', 'gen', null),
      makePrior('2026-12-02', 't_gen', 'gen', null),
      makePrior('2026-12-03', 't_gen', 'gen', null),
      makePrior('2026-12-01', 't_k1', 'k1cat', 'kid1'),
      makePrior('2026-12-02', 't_k1', 'k1cat', 'kid1'),
      makePrior('2026-12-03', 't_k1', 'k1cat', 'kid1'),
    ];

    const kid1View = buildKidDayView({
      kidUid: 'kid1',
      viewerUid: 'kid1',
      viewerRole: 'kid',
      dateStr: '2026-12-04',
      categories,
      tasks,
      completions: priorCompletions,
      workweekDays: [0, 1, 2, 3, 4],
      maxConsecutiveTaskDays: 3,
    });
    expect(kid1View.completedToday).toHaveLength(0);
    expect(kid1View.activeGeneral[0].isCooldownLocked).toBe(true);
    expect(kid1View.activeGeneral[0].priorConsecutiveDays).toBe(3);
    expect(kid1View.activeGeneral[0].canComplete).toBe(false);
    expect(kid1View.activePersonal[0].isCooldownLocked).toBe(false);
    expect(kid1View.activePersonal[0].canComplete).toBe(true);

    const kid2View = buildKidDayView({
      kidUid: 'kid2',
      viewerUid: 'kid2',
      viewerRole: 'kid',
      dateStr: '2026-12-04',
      categories,
      tasks,
      completions: priorCompletions,
      workweekDays: [0, 1, 2, 3, 4],
      maxConsecutiveTaskDays: 3,
    });
    expect(kid2View.activeGeneral[0].isCooldownLocked).toBe(false);
    expect(kid2View.activeGeneral[0].priorConsecutiveDays).toBe(0);
    expect(kid2View.activeGeneral[0].canComplete).toBe(true);

    const managerPreview = buildKidDayView({
      kidUid: 'kid1',
      viewerUid: 'p1',
      viewerRole: 'home_manager',
      dateStr: '2026-12-04',
      categories,
      tasks,
      completions: priorCompletions,
      workweekDays: [0, 1, 2, 3, 4],
      maxConsecutiveTaskDays: 3,
    });
    expect(managerPreview.activeGeneral[0].isCooldownLocked).toBe(true);
    expect(managerPreview.activeGeneral[0].priorConsecutiveDays).toBe(3);
    expect(managerPreview.activeGeneral[0].canComplete).toBe(true);

    const kid1WithPersonalDone = buildKidDayView({
      kidUid: 'kid1',
      viewerUid: 'kid1',
      viewerRole: 'kid',
      dateStr: '2026-12-04',
      categories,
      tasks,
      completions: [...priorCompletions, makePrior('2026-12-04', 't_k1', 'k1cat', 'kid1')],
      workweekDays: [0, 1, 2, 3, 4],
      maxConsecutiveTaskDays: 3,
    });
    expect(kid1WithPersonalDone.celebrationUnlocked).toBe(true);
  });
});
