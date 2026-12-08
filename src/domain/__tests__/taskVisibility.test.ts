import { describe, expect, it } from 'vitest';
import { buildKidDayView } from '../taskVisibility';
import { Category, TaskCompletion, TaskDifficulty, TaskTemplate } from '../../types/models';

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

const baseTasks: TaskTemplate[] = [
  makeTask('t_gen', 'Feed dog', 'gen', 0, 'easy'),
  makeTask('t_k1', 'Daniel homework', 'k1cat', 1),
  makeTask('t_k2', 'Maya piano', 'k2cat', 2),
];

const makeCompletion = (
  date: string,
  taskId: string,
  catId: string,
  assignedKidId: string | null,
  completedByUid = 'kid1',
  difficulty?: TaskDifficulty | null
): TaskCompletion => ({
  id: `${date}_${taskId}`,
  taskId,
  categoryId: catId,
  assignedKidId,
  difficulty,
  date,
  status: 'completed',
  completedByUid,
  markedByUid: completedByUid,
  completedAt: 1000,
  undoneAt: null,
  undoneByUid: null,
});

describe('buildKidDayView', () => {
  it('shows only personal + general tasks to each kid and sets difficulty on General tasks only', () => {
    const view = buildKidDayView({
      kidUid: 'kid1',
      viewerUid: 'kid1',
      viewerRole: 'kid',
      dateStr: '2026-12-03',
      categories,
      tasks: baseTasks,
      completions: [],
      workweekDays: [0, 1, 2, 3, 4],
    });

    expect(view.activePersonal.map((i) => i.task.id)).toEqual(['t_k1']);
    expect(view.activePersonal[0].difficulty).toBeNull();
    expect(view.activePersonal[0].availableHigherDifficulties).toEqual([]);
    expect(view.activeGeneral.map((i) => i.task.id)).toEqual(['t_gen']);
    expect(view.activeGeneral[0].difficulty).toBe('easy');
    expect(view.completedToday).toHaveLength(0);
  });

  it('hides completed general task from other kids active list and restricts Undo', () => {
    const completions: TaskCompletion[] = [
      makeCompletion('2026-12-03', 't_gen', 'gen', null, 'kid1', 'easy'),
    ];

    const kid2View = buildKidDayView({
      kidUid: 'kid2',
      viewerUid: 'kid2',
      viewerRole: 'kid',
      dateStr: '2026-12-03',
      categories,
      tasks: baseTasks,
      completions,
      workweekDays: [0, 1, 2, 3, 4],
    });

    expect(kid2View.activeGeneral).toHaveLength(0);
    expect(kid2View.completedToday).toHaveLength(1);
    expect(kid2View.completedToday[0].canUndo).toBe(false);
    expect(kid2View.completedToday[0].difficulty).toBe('easy');

    const kid1View = buildKidDayView({
      kidUid: 'kid1',
      viewerUid: 'kid1',
      viewerRole: 'kid',
      dateStr: '2026-12-03',
      categories,
      tasks: baseTasks,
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
      tasks: baseTasks,
      completions,
      workweekDays: [0, 1, 2, 3, 4],
    });
    expect(managerView.completedToday[0].canUndo).toBe(true);
  });

  it('locks all Easy General tasks after rotating across Easy tasks for 2 days while keeping Medium/Hard open, sibling unlocked, and manager override enabled', () => {
    const multiTasks: TaskTemplate[] = [
      makeTask('t_easy1', 'Feed dog', 'gen', 0, 'easy'),
      makeTask('t_easy2', 'Water plants', 'gen', 1, 'easy'),
      makeTask('t_med', 'Vacuum hall', 'gen', 2, 'medium'),
      makeTask('t_hard', 'Empty dishwasher', 'gen', 3, 'hard'),
      makeTask('t_k1', 'Daniel homework', 'k1cat', 4),
    ];

    const priorCompletions: TaskCompletion[] = [
      makeCompletion('2026-12-01', 't_easy1', 'gen', null, 'kid1', 'easy'),
      makeCompletion('2026-12-02', 't_easy2', 'gen', null, 'kid1', 'easy'),
      makeCompletion('2026-12-01', 't_k1', 'k1cat', 'kid1', 'kid1'),
      makeCompletion('2026-12-02', 't_k1', 'k1cat', 'kid1', 'kid1'),
    ];

    const kid1View = buildKidDayView({
      kidUid: 'kid1',
      viewerUid: 'kid1',
      viewerRole: 'kid',
      dateStr: '2026-12-03',
      categories,
      tasks: multiTasks,
      completions: priorCompletions,
      workweekDays: [0, 1, 2, 3, 4],
      difficultyCooldownLimits: { easy: 2, medium: 3, hard: 0 },
    });

    const easy1 = kid1View.activeGeneral.find((i) => i.task.id === 't_easy1')!;
    const easy2 = kid1View.activeGeneral.find((i) => i.task.id === 't_easy2')!;
    const med = kid1View.activeGeneral.find((i) => i.task.id === 't_med')!;
    const hard = kid1View.activeGeneral.find((i) => i.task.id === 't_hard')!;

    expect(easy1.isCooldownLocked).toBe(true);
    expect(easy1.priorConsecutiveDays).toBe(2);
    expect(easy1.canComplete).toBe(false);
    expect(easy1.availableHigherDifficulties).toEqual(['medium', 'hard']);

    expect(easy2.isCooldownLocked).toBe(true);
    expect(easy2.canComplete).toBe(false);
    expect(easy2.availableHigherDifficulties).toEqual(['medium', 'hard']);

    expect(med.isCooldownLocked).toBe(false);
    expect(med.canComplete).toBe(true);
    expect(hard.isCooldownLocked).toBe(false);
    expect(hard.canComplete).toBe(true);

    expect(kid1View.activePersonal[0].isCooldownLocked).toBe(false);
    expect(kid1View.activePersonal[0].canComplete).toBe(true);

    // Sibling is not locked
    const kid2View = buildKidDayView({
      kidUid: 'kid2',
      viewerUid: 'kid2',
      viewerRole: 'kid',
      dateStr: '2026-12-03',
      categories,
      tasks: multiTasks,
      completions: priorCompletions,
      workweekDays: [0, 1, 2, 3, 4],
      difficultyCooldownLimits: { easy: 2, medium: 3, hard: 0 },
    });
    expect(kid2View.activeGeneral.find((i) => i.task.id === 't_easy1')!.isCooldownLocked).toBe(false);

    // Manager previewing locked kid sees locked notice but can override
    const managerPreview = buildKidDayView({
      kidUid: 'kid1',
      viewerUid: 'p1',
      viewerRole: 'home_manager',
      dateStr: '2026-12-03',
      categories,
      tasks: multiTasks,
      completions: priorCompletions,
      workweekDays: [0, 1, 2, 3, 4],
      difficultyCooldownLimits: { easy: 2, medium: 3, hard: 0 },
    });
    const managerEasy1 = managerPreview.activeGeneral.find((i) => i.task.id === 't_easy1')!;
    expect(managerEasy1.isCooldownLocked).toBe(true);
    expect(managerEasy1.canComplete).toBe(true);

    // Celebration stays locked if personal done but unlocked Medium/Hard remain
    const personalDoneWithOpenHigher = buildKidDayView({
      kidUid: 'kid1',
      viewerUid: 'kid1',
      viewerRole: 'kid',
      dateStr: '2026-12-03',
      categories,
      tasks: multiTasks,
      completions: [...priorCompletions, makeCompletion('2026-12-03', 't_k1', 'k1cat', 'kid1', 'kid1')],
      workweekDays: [0, 1, 2, 3, 4],
      difficultyCooldownLimits: { easy: 2, medium: 3, hard: 0 },
    });
    expect(personalDoneWithOpenHigher.celebrationUnlocked).toBe(false);

    // Celebration unlocks when personal is done and every remaining General task is resting
    const onlyEasyTasks = [
      makeTask('t_easy1', 'Feed dog', 'gen', 0, 'easy'),
      makeTask('t_k1', 'Daniel homework', 'k1cat', 1),
    ];
    const allRemainingResting = buildKidDayView({
      kidUid: 'kid1',
      viewerUid: 'kid1',
      viewerRole: 'kid',
      dateStr: '2026-12-03',
      categories,
      tasks: onlyEasyTasks,
      completions: [...priorCompletions, makeCompletion('2026-12-03', 't_k1', 'k1cat', 'kid1', 'kid1')],
      workweekDays: [0, 1, 2, 3, 4],
      difficultyCooldownLimits: { easy: 2, medium: 3, hard: 0 },
    });
    expect(allRemainingResting.celebrationUnlocked).toBe(true);
    expect(allRemainingResting.activeGeneral[0].availableHigherDifficulties).toEqual([]);
  });

  it('computes partial availableHigherDifficulties for Easy->Medium-only and Medium->Hard-only (Review Focus #5)', () => {
    const easyAndMedOnly = [
      makeTask('t_easy', 'Feed dog', 'gen', 0, 'easy'),
      makeTask('t_med', 'Vacuum', 'gen', 1, 'medium'),
    ];
    const viewEasyMed = buildKidDayView({
      kidUid: 'kid1',
      viewerUid: 'kid1',
      viewerRole: 'kid',
      dateStr: '2026-12-03',
      categories,
      tasks: easyAndMedOnly,
      completions: [makeCompletion('2026-12-02', 't_easy', 'gen', null, 'kid1', 'easy')],
      workweekDays: [0, 1, 2, 3, 4],
      difficultyCooldownLimits: { easy: 1, medium: 3, hard: 0 },
    });
    expect(viewEasyMed.activeGeneral[0].availableHigherDifficulties).toEqual(['medium']);

    const medAndHardOnly = [
      makeTask('t_med', 'Vacuum', 'gen', 0, 'medium'),
      makeTask('t_hard', 'Dishwasher', 'gen', 1, 'hard'),
    ];
    const viewMedHard = buildKidDayView({
      kidUid: 'kid1',
      viewerUid: 'kid1',
      viewerRole: 'kid',
      dateStr: '2026-12-03',
      categories,
      tasks: medAndHardOnly,
      completions: [makeCompletion('2026-12-02', 't_med', 'gen', null, 'kid1', 'medium')],
      workweekDays: [0, 1, 2, 3, 4],
      difficultyCooldownLimits: { easy: 2, medium: 1, hard: 0 },
    });
    expect(viewMedHard.activeGeneral[0].isCooldownLocked).toBe(true);
    expect(viewMedHard.activeGeneral[0].availableHigherDifficulties).toEqual(['hard']);
  });
});
