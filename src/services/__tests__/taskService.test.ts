import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Category, TaskTemplate } from '../../types/models';

const store = new Map<string, Record<string, unknown>>();
const txSetSpy = vi.fn();
const txUpdateSpy = vi.fn();
const logAuditSpy = vi.fn();

vi.mock('../../lib/firebase', () => ({
  db: {},
}));

vi.mock('firebase/firestore', () => ({
  addDoc: vi.fn(),
  collection: vi.fn(),
  deleteDoc: vi.fn(),
  doc: (_db: unknown, ...segments: string[]) => ({ path: segments.join('/') }),
  onSnapshot: vi.fn(),
  orderBy: vi.fn(),
  query: vi.fn(),
  setDoc: vi.fn(),
  updateDoc: vi.fn(),
  where: vi.fn(),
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

const generalTask: TaskTemplate = {
  id: 't1',
  title: 'Feed dog',
  description: '',
  categoryId: 'c_gen',
  recurrence: { type: 'daily' },
  activeFrom: '2026-12-01',
  sortOrder: 0,
  createdByUid: 'p1',
  createdAt: 1,
  updatedAt: 1,
  deletedAt: null,
};

const personalTask: TaskTemplate = {
  ...generalTask,
  id: 't_p1',
  title: 'Make bed',
  categoryId: 'c_k1',
};

function seedCompletion(
  date: string,
  taskId: string,
  completedByUid: string,
  status: 'completed' | 'undone' = 'completed'
) {
  store.set(`households/h1/taskCompletions/${date}_${taskId}`, {
    id: `${date}_${taskId}`,
    taskId,
    categoryId: 'c_gen',
    assignedKidId: null,
    date,
    status,
    completedByUid,
    markedByUid: completedByUid,
    completedAt: 100,
    undoneAt: status === 'undone' ? 200 : null,
    undoneByUid: status === 'undone' ? completedByUid : null,
  });
}

describe('completeTaskTransactional cooldown enforcement', () => {
  beforeEach(() => {
    store.clear();
    txSetSpy.mockClear();
    txUpdateSpy.mockClear();
    logAuditSpy.mockClear();
  });

  it('blocks kid on Day 4 when household doc omits maxConsecutiveTaskDays (defaults to 3)', async () => {
    store.set('households/h1', { id: 'h1', name: 'Family' });
    seedCompletion('2026-12-01', 't1', 'k1');
    seedCompletion('2026-12-02', 't1', 'k1');
    seedCompletion('2026-12-03', 't1', 'k1');

    const result = await completeTaskTransactional({
      householdId: 'h1',
      task: generalTask,
      category: generalCat,
      date: '2026-12-04',
      actor: { uid: 'k1', displayName: 'Daniel' },
      actorRole: 'kid',
    });

    expect(result).toBe('cooldown_locked');
    expect(txSetSpy).not.toHaveBeenCalled();
    expect(txUpdateSpy).not.toHaveBeenCalled();
    expect(logAuditSpy).not.toHaveBeenCalled();
  });

  it('blocks kid on Day 7 when household maxConsecutiveTaskDays is 6 (above rules cap)', async () => {
    store.set('households/h1', { id: 'h1', name: 'Family', maxConsecutiveTaskDays: 6 });
    for (const d of ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']) {
      seedCompletion(d, 't1', 'k1');
    }

    const result = await completeTaskTransactional({
      householdId: 'h1',
      task: generalTask,
      category: generalCat,
      date: '2026-12-07',
      actor: { uid: 'k1', displayName: 'Daniel' },
      actorRole: 'kid',
    });

    expect(result).toBe('cooldown_locked');
    expect(txSetSpy).not.toHaveBeenCalled();
  });

  it('allows kid when prior day was undone, limit is 0, or task is personal', async () => {
    // Undone on Day 2
    store.set('households/h1', { id: 'h1', name: 'Family', maxConsecutiveTaskDays: 3 });
    seedCompletion('2026-12-01', 't1', 'k1');
    seedCompletion('2026-12-02', 't1', 'k1', 'undone');
    seedCompletion('2026-12-03', 't1', 'k1');

    const r1 = await completeTaskTransactional({
      householdId: 'h1',
      task: generalTask,
      category: generalCat,
      date: '2026-12-04',
      actor: { uid: 'k1', displayName: 'Daniel' },
      actorRole: 'kid',
    });
    expect(r1).toBe('completed');
    expect(txSetSpy).toHaveBeenCalledTimes(1);

    // Limit 0 (disabled)
    store.clear();
    txSetSpy.mockClear();
    store.set('households/h1', { id: 'h1', name: 'Family', maxConsecutiveTaskDays: 0 });
    seedCompletion('2026-12-01', 't1', 'k1');
    seedCompletion('2026-12-02', 't1', 'k1');
    seedCompletion('2026-12-03', 't1', 'k1');

    const r2 = await completeTaskTransactional({
      householdId: 'h1',
      task: generalTask,
      category: generalCat,
      date: '2026-12-04',
      actor: { uid: 'k1', displayName: 'Daniel' },
      actorRole: 'kid',
    });
    expect(r2).toBe('completed');
    expect(txSetSpy).toHaveBeenCalledTimes(1);

    // Personal task never blocked
    store.clear();
    txSetSpy.mockClear();
    store.set('households/h1', { id: 'h1', name: 'Family', maxConsecutiveTaskDays: 3 });
    seedCompletion('2026-12-01', 't_p1', 'k1');
    seedCompletion('2026-12-02', 't_p1', 'k1');
    seedCompletion('2026-12-03', 't_p1', 'k1');

    const r3 = await completeTaskTransactional({
      householdId: 'h1',
      task: personalTask,
      category: personalCat,
      date: '2026-12-04',
      actor: { uid: 'k1', displayName: 'Daniel' },
      actorRole: 'kid',
    });
    expect(r3).toBe('completed');
    expect(txSetSpy).toHaveBeenCalledTimes(1);
  });

  it('allows Home Manager override on Day 4 even with 3 consecutive prior days', async () => {
    store.set('households/h1', { id: 'h1', name: 'Family', maxConsecutiveTaskDays: 3 });
    seedCompletion('2026-12-01', 't1', 'k1');
    seedCompletion('2026-12-02', 't1', 'k1');
    seedCompletion('2026-12-03', 't1', 'k1');

    const result = await completeTaskTransactional({
      householdId: 'h1',
      task: generalTask,
      category: generalCat,
      date: '2026-12-04',
      actor: { uid: 'p1', displayName: 'Alex' },
      completedForUid: 'p1',
      actorRole: 'home_manager',
    });

    expect(result).toBe('completed');
    expect(txSetSpy).toHaveBeenCalledTimes(1);
  });
});
