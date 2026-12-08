import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Category, TaskDifficulty, TaskTemplate } from '../../types/models';

const store = new Map<string, Record<string, unknown>>();
const txSetSpy = vi.fn();
const txUpdateSpy = vi.fn();
const logAuditSpy = vi.fn();

interface MockWhereFilter {
  field: string;
  op: '>=' | '<=' | '==';
  value: unknown;
}

vi.mock('../../lib/firebase', () => ({
  db: {},
}));

vi.mock('firebase/firestore', () => ({
  addDoc: vi.fn(),
  collection: (_db: unknown, ...segments: string[]) => ({ path: segments.join('/') }),
  deleteDoc: vi.fn(),
  doc: (_db: unknown, ...segments: string[]) => ({ path: segments.join('/') }),
  getDoc: async (ref: { path: string }) => {
    const data = store.get(ref.path);
    return {
      id: ref.path.split('/').pop() ?? '',
      exists: () => data !== undefined,
      data: () => data,
    };
  },
  getDocs: async (q: { path: string; filters: MockWhereFilter[] }) => {
    const prefix = `${q.path}/`;
    const docs: Array<{ id: string; data: () => Record<string, unknown> }> = [];
    for (const [key, val] of store.entries()) {
      if (!key.startsWith(prefix)) continue;
      const rest = key.slice(prefix.length);
      if (rest.includes('/')) continue;
      const matches = q.filters.every((f) => {
        const fieldVal = val[f.field];
        if (f.op === '>=') return String(fieldVal) >= String(f.value);
        if (f.op === '<=') return String(fieldVal) <= String(f.value);
        return fieldVal === f.value;
      });
      if (matches) {
        docs.push({ id: rest, data: () => val });
      }
    }
    return { docs };
  },
  onSnapshot: vi.fn(),
  orderBy: vi.fn(),
  query: (colRef: { path: string }, ...filters: MockWhereFilter[]) => ({
    path: colRef.path,
    filters,
  }),
  setDoc: vi.fn(),
  updateDoc: vi.fn(),
  where: (field: string, op: '>=' | '<=' | '==', value: unknown): MockWhereFilter => ({
    field,
    op,
    value,
  }),
  runTransaction: async (_db: unknown, fn: (tx: unknown) => Promise<unknown>) => {
    const tx = {
      get: async (ref: { path: string }) => {
        const data = store.get(ref.path);
        return {
          exists: () => data !== undefined,
          data: () => data,
        };
      },
      set: (ref: { path: string }, payload: Record<string, unknown>) => {
        txSetSpy(ref.path, payload);
        store.set(ref.path, payload);
      },
      update: (ref: { path: string }, patch: Record<string, unknown>) => {
        txUpdateSpy(ref.path, patch);
        store.set(ref.path, { ...(store.get(ref.path) ?? {}), ...patch });
      },
    };
    return fn(tx);
  },
}));

vi.mock('../auditService', () => ({
  logAuditEvent: (...args: unknown[]) => logAuditSpy(...args),
}));

import { completeTaskTransactional } from '../taskService';

const generalCat: Category = {
  id: 'c_gen',
  name: 'General',
  color: 'teal',
  icon: 'home',
  assignedKidId: null,
  sortOrder: 0,
  createdAt: 1,
  updatedAt: 1,
  deletedAt: null,
};

const personalCat: Category = {
  id: 'c_k1',
  name: 'Daniel',
  color: 'blue',
  icon: 'book-open',
  assignedKidId: 'k1',
  sortOrder: 1,
  createdAt: 1,
  updatedAt: 1,
  deletedAt: null,
};

const makeTask = (
  id: string,
  title: string,
  categoryId: string,
  difficulty?: TaskDifficulty | null
): TaskTemplate => ({
  id,
  title,
  description: '',
  categoryId,
  difficulty,
  recurrence: { type: 'daily' },
  activeFrom: '2026-12-01',
  sortOrder: 0,
  createdByUid: 'p1',
  createdAt: 1,
  updatedAt: 1,
  deletedAt: null,
});

const easyTask1 = makeTask('t_easy1', 'Feed dog', 'c_gen', 'easy');
const easyTask3 = makeTask('t_easy3', 'Wipe table', 'c_gen', 'easy');
const mediumTask = makeTask('t_med', 'Vacuum hall', 'c_gen', 'medium');
const hardTask = makeTask('t_hard', 'Empty dishwasher', 'c_gen', 'hard');
const legacyGeneralTask = makeTask('t_legacy', 'Take out trash', 'c_gen');
const personalTask = makeTask('t_p1', 'Make bed', 'c_k1', null);

function seedCompletion(
  date: string,
  taskId: string,
  completedByUid: string,
  options: {
    status?: 'completed' | 'undone';
    difficulty?: TaskDifficulty | null;
    assignedKidId?: string | null;
  } = {}
) {
  const status = options.status ?? 'completed';
  store.set(`households/h1/taskCompletions/${date}_${taskId}`, {
    id: `${date}_${taskId}`,
    taskId,
    categoryId: options.assignedKidId ? 'c_k1' : 'c_gen',
    assignedKidId: options.assignedKidId ?? null,
    ...(options.difficulty !== undefined ? { difficulty: options.difficulty } : {}),
    date,
    status,
    completedByUid,
    markedByUid: completedByUid,
    completedAt: 100,
    undoneAt: status === 'undone' ? 200 : null,
    undoneByUid: status === 'undone' ? completedByUid : null,
  });
}

describe('completeTaskTransactional difficulty-level cooldown & snapshotting', () => {
  beforeEach(() => {
    store.clear();
    txSetSpy.mockClear();
    txUpdateSpy.mockClear();
    logAuditSpy.mockClear();
  });

  it('blocks kid rotating across Easy tasks on Day 3 with default Easy=2, while allowing Medium and snapshotting difficulty', async () => {
    store.set('households/h1', { id: 'h1', name: 'Family' });
    seedCompletion('2026-12-01', 't_easy1', 'k1', { difficulty: 'easy' });
    seedCompletion('2026-12-02', 't_easy2', 'k1', { difficulty: 'easy' });

    const easyResult = await completeTaskTransactional({
      householdId: 'h1',
      task: easyTask3,
      category: generalCat,
      date: '2026-12-03',
      actor: { uid: 'k1', displayName: 'Daniel' },
      actorRole: 'kid',
    });

    expect(easyResult).toBe('cooldown_locked');
    expect(txSetSpy).not.toHaveBeenCalled();
    expect(txUpdateSpy).not.toHaveBeenCalled();
    expect(logAuditSpy).not.toHaveBeenCalled();

    const medResult = await completeTaskTransactional({
      householdId: 'h1',
      task: mediumTask,
      category: generalCat,
      date: '2026-12-03',
      actor: { uid: 'k1', displayName: 'Daniel' },
      actorRole: 'kid',
    });

    expect(medResult).toBe('completed');
    expect(txSetSpy).toHaveBeenCalledWith(
      'households/h1/taskCompletions/2026-12-03_t_med',
      expect.objectContaining({ difficulty: 'medium' })
    );
  });

  it('allows Hard tasks unlimited when Hard=0 even after 5 consecutive days and snapshots hard', async () => {
    store.set('households/h1', {
      id: 'h1',
      name: 'Family',
      difficultyCooldownLimits: { easy: 2, medium: 3, hard: 0 },
    });
    for (const d of ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05']) {
      seedCompletion(d, 't_hard', 'k1', { difficulty: 'hard' });
    }

    const result = await completeTaskTransactional({
      householdId: 'h1',
      task: hardTask,
      category: generalCat,
      date: '2026-12-06',
      actor: { uid: 'k1', displayName: 'Daniel' },
      actorRole: 'kid',
    });

    expect(result).toBe('completed');
    expect(txSetSpy).toHaveBeenCalledWith(
      'households/h1/taskCompletions/2026-12-06_t_hard',
      expect.objectContaining({ difficulty: 'hard' })
    );
  });

  it('honors snapshotted completion.difficulty even after template difficulty was edited (Review Focus #1)', async () => {
    store.set('households/h1', { id: 'h1', name: 'Family' });
    // Prior completions were snapshotted as easy, even though template is now hard
    store.set('households/h1/taskTemplates/t_changed', { id: 't_changed', difficulty: 'hard' });
    seedCompletion('2026-12-01', 't_changed', 'k1', { difficulty: 'easy' });
    seedCompletion('2026-12-02', 't_changed', 'k1', { difficulty: 'easy' });

    const result = await completeTaskTransactional({
      householdId: 'h1',
      task: easyTask1,
      category: generalCat,
      date: '2026-12-03',
      actor: { uid: 'k1', displayName: 'Daniel' },
      actorRole: 'kid',
      tasksById: new Map([['t_changed', { difficulty: 'hard' }]]),
    });

    expect(result).toBe('cooldown_locked');
  });

  it('resolves legacy completions missing difficulty via taskTemplates or medium fallback (Review Focus #2)', async () => {
    store.set('households/h1', { id: 'h1', name: 'Family' });
    // Template doc for t_old_easy says easy, while t_purged has no template doc (defaults to medium)
    store.set('households/h1/taskTemplates/t_old_easy', { id: 't_old_easy', difficulty: 'easy' });
    seedCompletion('2026-12-01', 't_old_easy', 'k1');
    seedCompletion('2026-12-02', 't_old_easy', 'k1');

    const easyLocked = await completeTaskTransactional({
      householdId: 'h1',
      task: easyTask1,
      category: generalCat,
      date: '2026-12-03',
      actor: { uid: 'k1', displayName: 'Daniel' },
      actorRole: 'kid',
    });
    expect(easyLocked).toBe('cooldown_locked');

    // Legacy untagged completions for purged/untagged tasks default to medium -> locks on Day 4 (Medium=3)
    store.clear();
    store.set('households/h1', { id: 'h1', name: 'Family' });
    seedCompletion('2026-12-01', 't_purged_a', 'k1');
    seedCompletion('2026-12-02', 't_legacy', 'k1');
    seedCompletion('2026-12-03', 't_purged_b', 'k1');

    const medLocked = await completeTaskTransactional({
      householdId: 'h1',
      task: legacyGeneralTask,
      category: generalCat,
      date: '2026-12-04',
      actor: { uid: 'k1', displayName: 'Daniel' },
      actorRole: 'kid',
    });
    expect(medLocked).toBe('cooldown_locked');
  });

  it('updates difficulty, categoryId, and assignedKidId when re-completing an undone completion after template edit or category scope switch (Review Focus #4)', async () => {
    store.set('households/h1', { id: 'h1', name: 'Family' });
    // Initially completed & undone as a personal task (assignedKidId: 'k1', categoryId: 'c_k1', difficulty: null)
    seedCompletion('2026-12-03', 't_med', 'k1', {
      status: 'undone',
      assignedKidId: 'k1',
      difficulty: null,
    });

    const result = await completeTaskTransactional({
      householdId: 'h1',
      task: mediumTask, // now moved to General category c_gen with difficulty 'medium'
      category: generalCat,
      date: '2026-12-03',
      actor: { uid: 'k1', displayName: 'Daniel' },
      actorRole: 'kid',
    });

    expect(result).toBe('completed');
    expect(txUpdateSpy).toHaveBeenCalledWith(
      'households/h1/taskCompletions/2026-12-03_t_med',
      expect.objectContaining({
        status: 'completed',
        categoryId: 'c_gen',
        assignedKidId: null,
        difficulty: 'medium',
      })
    );
  });

  it('writes difficulty: null on personal tasks and never locks them; allows Home Manager override on locked General tasks', async () => {
    store.set('households/h1', {
      id: 'h1',
      name: 'Family',
      difficultyCooldownLimits: { easy: 1, medium: 1, hard: 1 },
    });
    seedCompletion('2026-12-02', 't_p1', 'k1', { assignedKidId: 'k1' });

    const personalResult = await completeTaskTransactional({
      householdId: 'h1',
      task: personalTask,
      category: personalCat,
      date: '2026-12-03',
      actor: { uid: 'k1', displayName: 'Daniel' },
      actorRole: 'kid',
    });
    expect(personalResult).toBe('completed');
    expect(txSetSpy).toHaveBeenCalledWith(
      'households/h1/taskCompletions/2026-12-03_t_p1',
      expect.objectContaining({ difficulty: null })
    );

    txSetSpy.mockClear();
    seedCompletion('2026-12-02', 't_easy1', 'k1', { difficulty: 'easy' });

    const managerResult = await completeTaskTransactional({
      householdId: 'h1',
      task: easyTask3,
      category: generalCat,
      date: '2026-12-03',
      actor: { uid: 'p1', displayName: 'Alex' },
      completedForUid: 'p1',
      actorRole: 'home_manager',
    });
    expect(managerResult).toBe('completed');
    expect(txSetSpy).toHaveBeenCalledWith(
      'households/h1/taskCompletions/2026-12-03_t_easy3',
      expect.objectContaining({ completedByUid: 'p1', difficulty: 'easy' })
    );
  });
});
