import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  isDifficultyOnCooldown,
  resolveDifficultyCooldownLimits,
  resolveTaskDifficulty,
} from '../domain/difficultyCooldown';
import { shiftDate } from '../domain/dateUtils';
import {
  Category,
  CategoryColor,
  DifficultyCooldownLimits,
  TaskComment,
  TaskCompletion,
  TaskDifficulty,
  TaskRecurrence,
  TaskTemplate,
  UserRole,
} from '../types/models';
import { logAuditEvent } from './auditService';

// Categories
export function subscribeCategories(
  householdId: string,
  onData: (categories: Category[]) => void
): () => void {
  return onSnapshot(collection(db, 'households', householdId, 'categories'), (snap) => {
    const list = snap.docs.map((d) => ({ ...(d.data() as Omit<Category, 'id'>), id: d.id }));
    list.sort((a, b) => a.sortOrder - b.sortOrder);
    onData(list);
  });
}

export async function createCategory(
  householdId: string,
  input: {
    name: string;
    color: CategoryColor;
    icon: string;
    assignedKidId: string | null;
    sortOrder?: number;
  },
  actor: { uid: string; displayName: string }
): Promise<Category> {
  const ref = doc(collection(db, 'households', householdId, 'categories'));
  const now = Date.now();
  const cat: Category = {
    id: ref.id,
    name: input.name.trim(),
    color: input.color,
    icon: input.icon,
    assignedKidId: input.assignedKidId,
    sortOrder: input.sortOrder ?? now,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
  await setDoc(ref, cat);
  await logAuditEvent(householdId, {
    action: 'category_created',
    actorUid: actor.uid,
    actorName: actor.displayName,
    targetType: 'category',
    targetId: cat.id,
    metadata: { name: cat.name },
  });
  return cat;
}

export async function updateCategory(
  householdId: string,
  categoryId: string,
  patch: Partial<Pick<Category, 'name' | 'color' | 'icon' | 'assignedKidId' | 'sortOrder'>>,
  actor: { uid: string; displayName: string }
): Promise<void> {
  await updateDoc(doc(db, 'households', householdId, 'categories', categoryId), {
    ...patch,
    updatedAt: Date.now(),
  });
  await logAuditEvent(householdId, {
    action: 'category_updated',
    actorUid: actor.uid,
    actorName: actor.displayName,
    targetType: 'category',
    targetId: categoryId,
  });
}

export async function softDeleteCategory(
  householdId: string,
  categoryId: string,
  actor: { uid: string; displayName: string }
): Promise<void> {
  await updateDoc(doc(db, 'households', householdId, 'categories', categoryId), {
    deletedAt: Date.now(),
    updatedAt: Date.now(),
  });
  await logAuditEvent(householdId, {
    action: 'category_deleted',
    actorUid: actor.uid,
    actorName: actor.displayName,
    targetType: 'category',
    targetId: categoryId,
  });
}

export async function restoreCategory(
  householdId: string,
  categoryId: string,
  actor: { uid: string; displayName: string }
): Promise<void> {
  await updateDoc(doc(db, 'households', householdId, 'categories', categoryId), {
    deletedAt: null,
    updatedAt: Date.now(),
  });
  await logAuditEvent(householdId, {
    action: 'category_restored',
    actorUid: actor.uid,
    actorName: actor.displayName,
    targetType: 'category',
    targetId: categoryId,
  });
}

export async function purgeCategory(
  householdId: string,
  categoryId: string,
  actor: { uid: string; displayName: string }
): Promise<void> {
  await deleteDoc(doc(db, 'households', householdId, 'categories', categoryId));
  await logAuditEvent(householdId, {
    action: 'category_purged',
    actorUid: actor.uid,
    actorName: actor.displayName,
    targetType: 'category',
    targetId: categoryId,
  });
}

// Task Templates
export function subscribeTasks(
  householdId: string,
  onData: (tasks: TaskTemplate[]) => void
): () => void {
  return onSnapshot(collection(db, 'households', householdId, 'taskTemplates'), (snap) => {
    const list = snap.docs.map((d) => ({ ...(d.data() as Omit<TaskTemplate, 'id'>), id: d.id }));
    list.sort((a, b) => a.sortOrder - b.sortOrder);
    onData(list);
  });
}

export async function createTask(
  householdId: string,
  input: {
    title: string;
    description: string;
    categoryId: string;
    difficulty?: TaskDifficulty | null;
    recurrence: TaskRecurrence;
    activeFrom: string;
    sortOrder?: number;
  },
  actor: { uid: string; displayName: string }
): Promise<TaskTemplate> {
  const ref = doc(collection(db, 'households', householdId, 'taskTemplates'));
  const now = Date.now();
  const task: TaskTemplate = {
    id: ref.id,
    title: input.title.trim(),
    description: input.description.trim(),
    categoryId: input.categoryId,
    difficulty: input.difficulty ?? null,
    recurrence: input.recurrence,
    activeFrom: input.activeFrom,
    sortOrder: input.sortOrder ?? now,
    createdByUid: actor.uid,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
  await setDoc(ref, task);
  await logAuditEvent(householdId, {
    action: 'task_created',
    actorUid: actor.uid,
    actorName: actor.displayName,
    targetType: 'task',
    targetId: task.id,
    metadata: { title: task.title },
  });
  return task;
}

export async function updateTask(
  householdId: string,
  taskId: string,
  patch: Partial<
    Pick<
      TaskTemplate,
      'title' | 'description' | 'categoryId' | 'difficulty' | 'recurrence' | 'activeFrom' | 'sortOrder'
    >
  >,
  actor: { uid: string; displayName: string }
): Promise<void> {
  await updateDoc(doc(db, 'households', householdId, 'taskTemplates', taskId), {
    ...patch,
    updatedAt: Date.now(),
  });
  await logAuditEvent(householdId, {
    action: 'task_updated',
    actorUid: actor.uid,
    actorName: actor.displayName,
    targetType: 'task',
    targetId: taskId,
  });
}

export async function softDeleteTask(
  householdId: string,
  taskId: string,
  actor: { uid: string; displayName: string }
): Promise<void> {
  await updateDoc(doc(db, 'households', householdId, 'taskTemplates', taskId), {
    deletedAt: Date.now(),
    updatedAt: Date.now(),
  });
  await logAuditEvent(householdId, {
    action: 'task_deleted',
    actorUid: actor.uid,
    actorName: actor.displayName,
    targetType: 'task',
    targetId: taskId,
  });
}

export async function restoreTask(
  householdId: string,
  taskId: string,
  actor: { uid: string; displayName: string }
): Promise<void> {
  await updateDoc(doc(db, 'households', householdId, 'taskTemplates', taskId), {
    deletedAt: null,
    updatedAt: Date.now(),
  });
  await logAuditEvent(householdId, {
    action: 'task_restored',
    actorUid: actor.uid,
    actorName: actor.displayName,
    targetType: 'task',
    targetId: taskId,
  });
}

export async function purgeTask(
  householdId: string,
  taskId: string,
  actor: { uid: string; displayName: string }
): Promise<void> {
  await deleteDoc(doc(db, 'households', householdId, 'taskTemplates', taskId));
  await logAuditEvent(householdId, {
    action: 'task_purged',
    actorUid: actor.uid,
    actorName: actor.displayName,
    targetType: 'task',
    targetId: taskId,
  });
}

// Completions
export function subscribeCompletionsForDateRange(
  householdId: string,
  startDate: string,
  endDate: string,
  onData: (completions: TaskCompletion[]) => void
): () => void {
  const q = query(
    collection(db, 'households', householdId, 'taskCompletions'),
    where('date', '>=', startDate),
    where('date', '<=', endDate)
  );
  return onSnapshot(q, (snap) => {
    onData(snap.docs.map((d) => ({ ...(d.data() as Omit<TaskCompletion, 'id'>), id: d.id })));
  });
}

export async function completeTaskTransactional(input: {
  householdId: string;
  task: TaskTemplate;
  category: Category;
  date: string;
  actor: { uid: string; displayName: string };
  completedForUid?: string;
  actorRole?: UserRole;
  tasksById?: ReadonlyMap<string, Pick<TaskTemplate, 'difficulty'>>;
}): Promise<'completed' | 'already_completed' | 'cooldown_locked'> {
  const { householdId, task, category, date, actor, completedForUid, actorRole, tasksById } = input;
  const completionId = `${date}_${task.id}`;
  const ref = doc(db, 'households', householdId, 'taskCompletions', completionId);
  const targetUid = completedForUid ?? actor.uid;
  const isGeneral = category.assignedKidId === null;

  if (actorRole === 'kid' && isGeneral) {
    const hhSnap = await getDoc(doc(db, 'households', householdId));
    const limits = resolveDifficultyCooldownLimits(
      hhSnap.exists()
        ? (hhSnap.data().difficultyCooldownLimits as Partial<DifficultyCooldownLimits> | undefined)
        : undefined
    );
    const taskDifficulty = resolveTaskDifficulty(task.difficulty);
    const limit = limits[taskDifficulty];

    if (limit > 0) {
      const lookbackStart = shiftDate(date, -limit);
      const lookbackEnd = shiftDate(date, -1);
      const priorSnap = await getDocs(
        query(
          collection(db, 'households', householdId, 'taskCompletions'),
          where('date', '>=', lookbackStart),
          where('date', '<=', lookbackEnd)
        )
      );
      const priorCompletions: TaskCompletion[] = priorSnap.docs.map((d) => ({
        ...(d.data() as Omit<TaskCompletion, 'id'>),
        id: d.id,
      }));

      const resolvedTasksById = new Map<string, Pick<TaskTemplate, 'difficulty'>>(tasksById);
      resolvedTasksById.set(task.id, task);

      const missingTemplateIds = new Set<string>();
      for (const c of priorCompletions) {
        if (
          c.status === 'completed' &&
          c.completedByUid === targetUid &&
          c.assignedKidId === null &&
          !c.difficulty &&
          !resolvedTasksById.has(c.taskId)
        ) {
          missingTemplateIds.add(c.taskId);
        }
      }

      if (missingTemplateIds.size > 0) {
        const templateSnaps = await Promise.all(
          Array.from(missingTemplateIds, (tid) =>
            getDoc(doc(db, 'households', householdId, 'taskTemplates', tid))
          )
        );
        for (const tSnap of templateSnaps) {
          if (tSnap.exists()) {
            resolvedTasksById.set(tSnap.id, {
              difficulty: tSnap.data().difficulty as TaskDifficulty | null | undefined,
            });
          }
        }
      }

      const cooldown = isDifficultyOnCooldown({
        difficulty: taskDifficulty,
        isGeneral: true,
        kidUid: targetUid,
        dateStr: date,
        completions: priorCompletions,
        tasksById: resolvedTasksById,
        difficultyCooldownLimits: limits,
      });
      if (cooldown.isLocked) {
        return 'cooldown_locked';
      }
    }
  }

  const snapshotDifficulty: TaskDifficulty | null = isGeneral
    ? resolveTaskDifficulty(task.difficulty)
    : null;

  const result = await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists() && snap.data().status === 'completed') {
      return 'already_completed' as const;
    }

    const now = Date.now();
    const payload: TaskCompletion = {
      id: completionId,
      taskId: task.id,
      categoryId: category.id,
      assignedKidId: category.assignedKidId,
      difficulty: snapshotDifficulty,
      date,
      status: 'completed',
      completedByUid: targetUid,
      markedByUid: actor.uid,
      completedAt: now,
      undoneAt: null,
      undoneByUid: null,
    };

    if (snap.exists()) {
      tx.update(ref, {
        status: 'completed',
        categoryId: payload.categoryId,
        assignedKidId: payload.assignedKidId,
        difficulty: snapshotDifficulty,
        completedByUid: payload.completedByUid,
        markedByUid: payload.markedByUid,
        completedAt: now,
        undoneAt: null,
        undoneByUid: null,
      });
    } else {
      tx.set(ref, payload);
    }

    return 'completed' as const;
  });

  if (result === 'completed') {
    await logAuditEvent(householdId, {
      action: 'task_completed',
      actorUid: actor.uid,
      actorName: actor.displayName,
      targetType: 'completion',
      targetId: completionId,
      metadata: { taskTitle: task.title, date },
    });
  }

  return result;
}

export async function undoTaskCompletion(input: {
  householdId: string;
  task: TaskTemplate;
  date: string;
  actor: { uid: string; displayName: string };
}): Promise<void> {
  const { householdId, task, date, actor } = input;
  const completionId = `${date}_${task.id}`;
  const ref = doc(db, 'households', householdId, 'taskCompletions', completionId);
  await updateDoc(ref, {
    status: 'undone',
    undoneAt: Date.now(),
    undoneByUid: actor.uid,
  });
  await logAuditEvent(householdId, {
    action: 'task_undone',
    actorUid: actor.uid,
    actorName: actor.displayName,
    targetType: 'completion',
    targetId: completionId,
    metadata: { taskTitle: task.title, date },
  });
}

// Comments
export function subscribeCommentsForDate(
  householdId: string,
  date: string,
  onData: (comments: TaskComment[]) => void
): () => void {
  const q = query(
    collection(db, 'households', householdId, 'taskComments'),
    where('date', '==', date),
    orderBy('createdAt', 'asc')
  );
  return onSnapshot(q, (snap) => {
    onData(
      snap.docs
        .map((d) => ({ ...(d.data() as Omit<TaskComment, 'id'>), id: d.id }))
        .filter((c) => c.deletedAt == null)
    );
  });
}

export async function addTaskComment(input: {
  householdId: string;
  taskId: string;
  date: string;
  author: { uid: string; displayName: string; avatarId: string };
  text: string;
}): Promise<void> {
  const trimmed = input.text.trim();
  if (!trimmed) return;
  const ref = await addDoc(collection(db, 'households', input.householdId, 'taskComments'), {
    taskId: input.taskId,
    date: input.date,
    authorUid: input.author.uid,
    authorName: input.author.displayName,
    authorAvatarId: input.author.avatarId,
    text: trimmed.slice(0, 500),
    createdAt: Date.now(),
    deletedAt: null,
  });
  await logAuditEvent(input.householdId, {
    action: 'comment_added',
    actorUid: input.author.uid,
    actorName: input.author.displayName,
    targetType: 'comment',
    targetId: ref.id,
    metadata: { taskId: input.taskId, date: input.date },
  });
}
