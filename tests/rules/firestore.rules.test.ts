import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  Timestamp,
  deleteDoc,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let testEnv: RulesTestEnvironment;

function todayUtcStr(): string {
  return new Date().toISOString().slice(0, 10);
}

function daysAgoStr(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

function shiftIsoDate(dateStr: string, deltaDays: number): string {
  const [y, m, day] = dateStr.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1, day, 12, 0, 0));
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

function shiftedTodayWindowStr(): string {
  const now = Date.now();
  const today = new Date(now).toISOString().slice(0, 10);
  const plus14 = new Date(now + 14 * 3600_000).toISOString().slice(0, 10);
  if (plus14 !== today) return plus14;
  return new Date(now - 14 * 3600_000).toISOString().slice(0, 10);
}

beforeAll(async () => {
  const rules = readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8');
  testEnv = await initializeTestEnvironment({
    projectId: 'demo-kiddodo-rules-test',
    firestore: {
      rules,
      host: '127.0.0.1',
      port: 8080,
    },
  });
});

afterAll(async () => {
  await testEnv?.cleanup();
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'systemAdmins/admin@family.test'), {
      email: 'admin@family.test',
      createdAt: 1,
    });
    await setDoc(doc(db, 'households/h1'), {
      id: 'h1',
      name: 'Family One',
      defaultLang: 'en',
      workweekDays: [0, 1, 2, 3, 4],
      timezone: 'UTC',
      createdByUid: 'p1',
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
    });
    await setDoc(doc(db, 'households/h2'), {
      id: 'h2',
      name: 'Family Two',
      defaultLang: 'en',
      workweekDays: [1, 2, 3, 4, 5],
      timezone: 'UTC',
      createdByUid: 'other_p',
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
    });

    // Dual-role System Admin + Home Manager in h1
    await setDoc(doc(db, 'users/p1'), {
      uid: 'p1',
      email: 'admin@family.test',
      displayName: 'Alex',
      avatarId: 'owl',
      preferredLang: 'en',
      isSystemAdmin: true,
      householdId: 'h1',
      role: 'home_manager',
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
    });

    await setDoc(doc(db, 'users/k1'), {
      uid: 'k1',
      email: 'kid1@family.test',
      displayName: 'Daniel',
      avatarId: 'dino',
      preferredLang: 'en',
      isSystemAdmin: false,
      householdId: 'h1',
      role: 'kid',
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
    });

    await setDoc(doc(db, 'users/k2'), {
      uid: 'k2',
      email: 'kid2@family.test',
      displayName: 'Maya',
      avatarId: 'cat',
      preferredLang: 'en',
      isSystemAdmin: false,
      householdId: 'h1',
      role: 'kid',
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
    });

    await setDoc(doc(db, 'users/other_p'), {
      uid: 'other_p',
      email: 'other@family.test',
      displayName: 'Other Parent',
      avatarId: 'bear',
      preferredLang: 'en',
      isSystemAdmin: false,
      householdId: 'h2',
      role: 'home_manager',
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
    });

    await setDoc(doc(db, 'households/h1/categories/c_gen'), {
      id: 'c_gen',
      name: 'General',
      color: 'teal',
      icon: 'home',
      assignedKidId: null,
      sortOrder: 0,
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
    });

    await setDoc(doc(db, 'households/h1/taskTemplates/t1'), {
      id: 't1',
      title: 'Feed dog',
      description: '',
      categoryId: 'c_gen',
      recurrence: { type: 'daily' },
      activeFrom: '2026-01-01',
      sortOrder: 0,
      createdByUid: 'p1',
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
    });

    await setDoc(doc(db, 'households/h1/categories/c_k1'), {
      id: 'c_k1',
      name: 'Daniel',
      color: 'blue',
      icon: 'book-open',
      assignedKidId: 'k1',
      sortOrder: 1,
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
    });

    await setDoc(doc(db, 'households/h1/taskTemplates/t_p1'), {
      id: 't_p1',
      title: 'Make bed',
      description: '',
      categoryId: 'c_k1',
      recurrence: { type: 'daily' },
      activeFrom: '2026-01-01',
      sortOrder: 1,
      createdByUid: 'p1',
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
    });
  });
});

describe('Firestore Security Rules', () => {
  it('denies unauthenticated reads and writes everywhere', async () => {
    const anon = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(anon, 'households/h1')));
    await assertFails(getDoc(doc(anon, 'translations/en')));
    await assertFails(setDoc(doc(anon, 'users/x'), { uid: 'x' }));
  });

  it('enforces cross-household tenant isolation', async () => {
    const k1Db = testEnv
      .authenticatedContext('k1', { email: 'kid1@family.test' })
      .firestore();
    await assertSucceeds(getDoc(doc(k1Db, 'households/h1')));
    await assertFails(getDoc(doc(k1Db, 'households/h2')));
    await assertFails(getDoc(doc(k1Db, 'users/other_p')));
  });

  it('allows dual-role systemAdmin + home_manager to manage both platform and own household', async () => {
    const adminDb = testEnv
      .authenticatedContext('p1', { email: 'admin@family.test' })
      .firestore();

    await assertSucceeds(
      setDoc(doc(adminDb, 'translations/en'), {
        langCode: 'en',
        name: 'English',
        dir: 'ltr',
        enabled: true,
        strings: { 'app.title': 'KiddoDo' },
        updatedAt: 10,
        updatedByUid: 'p1',
      })
    );

    await assertSucceeds(
      setDoc(doc(adminDb, 'households/h3'), {
        id: 'h3',
        name: 'New Household',
        defaultLang: 'he',
        workweekDays: [0, 1, 2, 3, 4],
        timezone: 'Asia/Jerusalem',
        createdByUid: 'p1',
        createdAt: 10,
        updatedAt: 10,
        deletedAt: null,
      })
    );

    await assertSucceeds(
      setDoc(doc(adminDb, 'households/h1/taskTemplates/t2'), {
        id: 't2',
        title: 'Clean room',
        description: '',
        categoryId: 'c_gen',
        recurrence: { type: 'daily' },
        activeFrom: '2026-01-01',
        sortOrder: 1,
        createdByUid: 'p1',
        createdAt: 10,
        updatedAt: 10,
        deletedAt: null,
      })
    );
  });

  it('restricts kid capabilities: today completions, own undo, own avatar/lang only', async () => {
    const k1Db = testEnv
      .authenticatedContext('k1', { email: 'kid1@family.test' })
      .firestore();
    const k2Db = testEnv
      .authenticatedContext('k2', { email: 'kid2@family.test' })
      .firestore();
    const today = todayUtcStr();
    const oldDate = daysAgoStr(5);

    // Kid cannot create categories or tasks or promote self
    await assertFails(
      setDoc(doc(k1Db, 'households/h1/categories/bad'), { name: 'Bad' })
    );
    await assertFails(updateDoc(doc(k1Db, 'users/k1'), { role: 'home_manager' }));
    await assertFails(updateDoc(doc(k1Db, 'users/k1'), { isSystemAdmin: true }));

    // Kid CAN update own preferredLang and avatarId
    await assertSucceeds(
      updateDoc(doc(k1Db, 'users/k1'), { preferredLang: 'he', avatarId: 'fox', updatedAt: 20 })
    );

    // Kid CANNOT complete a task on a past date (5 days ago)
    await assertFails(
      setDoc(doc(k1Db, `households/h1/taskCompletions/${oldDate}_t1`), {
        id: `${oldDate}_t1`,
        taskId: 't1',
        categoryId: 'c_gen',
        assignedKidId: null,
        date: oldDate,
        status: 'completed',
        completedByUid: 'k1',
        markedByUid: 'k1',
        completedAt: 20,
        undoneAt: null,
        undoneByUid: null,
      })
    );

    // Kid CAN complete today's task
    await assertSucceeds(
      setDoc(doc(k1Db, `households/h1/taskCompletions/${today}_t1`), {
        id: `${today}_t1`,
        taskId: 't1',
        categoryId: 'c_gen',
        assignedKidId: null,
        date: today,
        status: 'completed',
        completedByUid: 'k1',
        markedByUid: 'k1',
        completedAt: 20,
        undoneAt: null,
        undoneByUid: null,
      })
    );

    // Kid 2 CANNOT undo Kid 1's completion
    await assertFails(
      updateDoc(doc(k2Db, `households/h1/taskCompletions/${today}_t1`), {
        status: 'undone',
        undoneAt: 25,
        undoneByUid: 'k2',
      })
    );

    // Kid 1 CAN undo their own completion today
    await assertSucceeds(
      updateDoc(doc(k1Db, `households/h1/taskCompletions/${today}_t1`), {
        status: 'undone',
        undoneAt: 30,
        undoneByUid: 'k1',
      })
    );
  });

  it('allows Home Manager to fix past-date completions', async () => {
    const p1Db = testEnv
      .authenticatedContext('p1', { email: 'admin@family.test' })
      .firestore();
    const oldDate = daysAgoStr(4);

    await assertSucceeds(
      setDoc(doc(p1Db, `households/h1/taskCompletions/${oldDate}_t1`), {
        id: `${oldDate}_t1`,
        taskId: 't1',
        categoryId: 'c_gen',
        assignedKidId: null,
        date: oldDate,
        status: 'completed',
        completedByUid: 'k1',
        markedByUid: 'p1',
        completedAt: 50,
        undoneAt: null,
        undoneByUid: null,
      })
    );
  });

  it('enforces atomic invite redemption and rejects invalid/expired invites', async () => {
    const futureTs = Timestamp.fromMillis(Date.now() + 86_400_000);
    const pastTs = Timestamp.fromMillis(Date.now() - 86_400_000);

    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'invites/validtoken12345678'), {
        token: 'validtoken12345678',
        householdId: 'h1',
        householdName: 'Family One',
        targetRole: 'kid',
        invitedLabel: 'New Kid',
        targetEmail: null,
        status: 'pending',
        invitedByUid: 'p1',
        acceptedByUid: null,
        expiresAt: futureTs,
        createdAt: 1,
      });
      await setDoc(doc(db, 'invites/expiredtoken123456'), {
        token: 'expiredtoken123456',
        householdId: 'h1',
        householdName: 'Family One',
        targetRole: 'kid',
        invitedLabel: 'Expired',
        targetEmail: null,
        status: 'pending',
        invitedByUid: 'p1',
        acceptedByUid: null,
        expiresAt: pastTs,
        createdAt: 1,
      });
    });

    const newKidDb = testEnv
      .authenticatedContext('newkid', { email: 'newkid@family.test' })
      .firestore();

    // Cannot self-create without redeeming valid invite
    await assertFails(
      setDoc(doc(newKidDb, 'users/newkid'), {
        uid: 'newkid',
        email: 'newkid@family.test',
        displayName: 'Cheater',
        avatarId: 'fox',
        preferredLang: 'en',
        isSystemAdmin: false,
        householdId: 'h1',
        role: 'home_manager',
        inviteToken: 'validtoken12345678',
        createdAt: 10,
        updatedAt: 10,
        deletedAt: null,
      })
    );

    // Cannot redeem expired invite
    const expiredBatch = writeBatch(newKidDb);
    expiredBatch.set(doc(newKidDb, 'users/newkid'), {
      uid: 'newkid',
      email: 'newkid@family.test',
      displayName: 'New Kid',
      avatarId: 'fox',
      preferredLang: 'en',
      isSystemAdmin: false,
      householdId: 'h1',
      role: 'kid',
      inviteToken: 'expiredtoken123456',
      createdAt: 10,
      updatedAt: 10,
      deletedAt: null,
    });
    expiredBatch.update(doc(newKidDb, 'invites/expiredtoken123456'), {
      status: 'accepted',
      acceptedByUid: 'newkid',
    });
    await assertFails(expiredBatch.commit());

    // Valid atomic batch succeeds
    const validBatch = writeBatch(newKidDb);
    validBatch.set(doc(newKidDb, 'users/newkid'), {
      uid: 'newkid',
      email: 'newkid@family.test',
      displayName: 'New Kid',
      avatarId: 'fox',
      preferredLang: 'en',
      isSystemAdmin: false,
      householdId: 'h1',
      role: 'kid',
      inviteToken: 'validtoken12345678',
      createdAt: 10,
      updatedAt: 10,
      deletedAt: null,
    });
    validBatch.update(doc(newKidDb, 'invites/validtoken12345678'), {
      status: 'accepted',
      acceptedByUid: 'newkid',
    });
    await assertSucceeds(validBatch.commit());
  });

  it('keeps auditLogs append-only', async () => {
    const k1Db = testEnv
      .authenticatedContext('k1', { email: 'kid1@family.test' })
      .firestore();
    const p1Db = testEnv
      .authenticatedContext('p1', { email: 'admin@family.test' })
      .firestore();

    await assertSucceeds(
      setDoc(doc(k1Db, 'households/h1/auditLogs/log1'), {
        id: 'log1',
        action: 'task_completed',
        actorUid: 'k1',
        actorName: 'Daniel',
        targetType: 'completion',
        targetId: 't1',
        createdAt: 100,
      })
    );

    await assertFails(updateDoc(doc(p1Db, 'households/h1/auditLogs/log1'), { actorName: 'Hack' }));
    await assertFails(deleteDoc(doc(p1Db, 'households/h1/auditLogs/log1')));
  });

  it('validates maxConsecutiveTaskDays range (0..30 int) on household updates', async () => {
    const p1Db = testEnv
      .authenticatedContext('p1', { email: 'admin@family.test' })
      .firestore();

    await assertSucceeds(updateDoc(doc(p1Db, 'households/h1'), { maxConsecutiveTaskDays: 0 }));
    await assertSucceeds(updateDoc(doc(p1Db, 'households/h1'), { maxConsecutiveTaskDays: 3 }));
    await assertSucceeds(updateDoc(doc(p1Db, 'households/h1'), { maxConsecutiveTaskDays: 30 }));

    await assertFails(updateDoc(doc(p1Db, 'households/h1'), { maxConsecutiveTaskDays: -1 }));
    await assertFails(updateDoc(doc(p1Db, 'households/h1'), { maxConsecutiveTaskDays: 31 }));
    await assertFails(updateDoc(doc(p1Db, 'households/h1'), { maxConsecutiveTaskDays: 2.5 }));
    await assertFails(updateDoc(doc(p1Db, 'households/h1'), { maxConsecutiveTaskDays: '3' }));
  });

  it('blocks kid from completing or re-completing General task after default 3 consecutive days (and blocks payload spoofing)', async () => {
    const k1Db = testEnv
      .authenticatedContext('k1', { email: 'kid1@family.test' })
      .firestore();
    const today = todayUtcStr();

    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      for (const offset of [1, 2, 3]) {
        const d = shiftIsoDate(today, -offset);
        await setDoc(doc(db, `households/h1/taskCompletions/${d}_t1`), {
          id: `${d}_t1`,
          taskId: 't1',
          categoryId: 'c_gen',
          assignedKidId: null,
          date: d,
          status: 'completed',
          completedByUid: 'k1',
          markedByUid: 'k1',
          completedAt: 10,
          undoneAt: null,
          undoneByUid: null,
        });
      }
    });

    // Blocked on create (h1 omits maxConsecutiveTaskDays -> defaults to 3)
    await assertFails(
      setDoc(doc(k1Db, `households/h1/taskCompletions/${today}_t1`), {
        id: `${today}_t1`,
        taskId: 't1',
        categoryId: 'c_gen',
        assignedKidId: null,
        date: today,
        status: 'completed',
        completedByUid: 'k1',
        markedByUid: 'k1',
        completedAt: 20,
        undoneAt: null,
        undoneByUid: null,
      })
    );

    // Blocked even if kid spoofs personal categoryId & assignedKidId in payload
    await assertFails(
      setDoc(doc(k1Db, `households/h1/taskCompletions/${today}_t1`), {
        id: `${today}_t1`,
        taskId: 't1',
        categoryId: 'c_k1',
        assignedKidId: 'k1',
        date: today,
        status: 'completed',
        completedByUid: 'k1',
        markedByUid: 'k1',
        completedAt: 20,
        undoneAt: null,
        undoneByUid: null,
      })
    );

    // Blocked on undone -> completed update as well
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, `households/h1/taskCompletions/${today}_t1`), {
        id: `${today}_t1`,
        taskId: 't1',
        categoryId: 'c_gen',
        assignedKidId: null,
        date: today,
        status: 'undone',
        completedByUid: 'k2',
        markedByUid: 'k2',
        completedAt: 15,
        undoneAt: 18,
        undoneByUid: 'k2',
      });
    });

    await assertFails(
      updateDoc(doc(k1Db, `households/h1/taskCompletions/${today}_t1`), {
        status: 'completed',
        completedByUid: 'k1',
        markedByUid: 'k1',
        completedAt: 25,
        undoneAt: null,
        undoneByUid: null,
      })
    );
  });

  it('enforces custom limits 1, 2, 3 in rules within 10-call budget and short-circuits cleanly for 0, 4, 6, 30', async () => {
    const k1Db = testEnv
      .authenticatedContext('k1', { email: 'kid1@family.test' })
      .firestore();
    const today = todayUtcStr();

    const seedDays = async (offsets: number[]) => {
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        const db = ctx.firestore();
        for (const offset of offsets) {
          const d = shiftIsoDate(today, -offset);
          await setDoc(doc(db, `households/h1/taskCompletions/${d}_t1`), {
            id: `${d}_t1`,
            taskId: 't1',
            categoryId: 'c_gen',
            assignedKidId: null,
            date: d,
            status: 'completed',
            completedByUid: 'k1',
            markedByUid: 'k1',
            completedAt: 10,
            undoneAt: null,
            undoneByUid: null,
          });
        }
      });
    };

    const setLimit = async (limitVal: number) => {
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        await updateDoc(doc(ctx.firestore(), 'households/h1'), {
          maxConsecutiveTaskDays: limitVal,
        });
      });
    };

    const attemptComplete = () =>
      setDoc(doc(k1Db, `households/h1/taskCompletions/${today}_t1`), {
        id: `${today}_t1`,
        taskId: 't1',
        categoryId: 'c_gen',
        assignedKidId: null,
        date: today,
        status: 'completed',
        completedByUid: 'k1',
        markedByUid: 'k1',
        completedAt: 20,
        undoneAt: null,
        undoneByUid: null,
      });

    // Limit 1 with 1 prior day -> denied
    await seedDays([1]);
    await setLimit(1);
    await assertFails(attemptComplete());

    // Limit 2 with 1 prior day -> allowed
    await setLimit(2);
    await assertSucceeds(attemptComplete());
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await deleteDoc(doc(ctx.firestore(), `households/h1/taskCompletions/${today}_t1`));
    });

    // Limit 2 with 2 prior days -> denied
    await seedDays([2]);
    await assertFails(attemptComplete());

    // Limit 3 with days -1, -2 completed and day -3 undone -> allowed (proves worst-case 10-call budget succeeds)
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const d3 = shiftIsoDate(today, -3);
      await setDoc(doc(ctx.firestore(), `households/h1/taskCompletions/${d3}_t1`), {
        id: `${d3}_t1`,
        taskId: 't1',
        categoryId: 'c_gen',
        assignedKidId: null,
        date: d3,
        status: 'undone',
        completedByUid: 'k1',
        markedByUid: 'k1',
        completedAt: 10,
        undoneAt: 15,
        undoneByUid: 'k1',
      });
    });
    await setLimit(3);
    await assertSucceeds(attemptComplete());
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await deleteDoc(doc(ctx.firestore(), `households/h1/taskCompletions/${today}_t1`));
    });

    // Limit 3 with all 3 prior days completed -> denied
    await seedDays([3]);
    await assertFails(attemptComplete());

    // Limits 4, 6, 30 -> rules short-circuit cleanly without hitting 10-call cap
    await seedDays([4, 5, 6]);
    for (const highLimit of [4, 6, 30]) {
      await setLimit(highLimit);
      await assertSucceeds(attemptComplete());
      await testEnv.withSecurityRulesDisabled(async (ctx) => {
        await deleteDoc(doc(ctx.firestore(), `households/h1/taskCompletions/${today}_t1`));
      });
    }

    // Limit 0 -> disabled -> allowed
    await setLimit(0);
    await assertSucceeds(attemptComplete());
  });

  it('allows completion on Day 5 gap, sibling/undone streak break, personal task, and Home Manager override', async () => {
    const k1Db = testEnv
      .authenticatedContext('k1', { email: 'kid1@family.test' })
      .firestore();
    const k2Db = testEnv
      .authenticatedContext('k2', { email: 'kid2@family.test' })
      .firestore();
    const p1Db = testEnv
      .authenticatedContext('p1', { email: 'admin@family.test' })
      .firestore();
    const today = todayUtcStr();

    // Day 5 gap: k1 completed days -4, -3, -2 (not -1) -> k1 allowed today
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      for (const offset of [2, 3, 4]) {
        const d = shiftIsoDate(today, -offset);
        await setDoc(doc(db, `households/h1/taskCompletions/${d}_t1`), {
          id: `${d}_t1`,
          taskId: 't1',
          categoryId: 'c_gen',
          assignedKidId: null,
          date: d,
          status: 'completed',
          completedByUid: 'k1',
          markedByUid: 'k1',
          completedAt: 10,
          undoneAt: null,
          undoneByUid: null,
        });
      }
    });
    await assertSucceeds(
      setDoc(doc(k1Db, `households/h1/taskCompletions/${today}_t1`), {
        id: `${today}_t1`,
        taskId: 't1',
        categoryId: 'c_gen',
        assignedKidId: null,
        date: today,
        status: 'completed',
        completedByUid: 'k1',
        markedByUid: 'k1',
        completedAt: 20,
        undoneAt: null,
        undoneByUid: null,
      })
    );
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await deleteDoc(doc(ctx.firestore(), `households/h1/taskCompletions/${today}_t1`));
    });

    // Now make -1 completed by k1 too (3-day streak: -3, -2, -1)
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const d1 = shiftIsoDate(today, -1);
      await setDoc(doc(ctx.firestore(), `households/h1/taskCompletions/${d1}_t1`), {
        id: `${d1}_t1`,
        taskId: 't1',
        categoryId: 'c_gen',
        assignedKidId: null,
        date: d1,
        status: 'completed',
        completedByUid: 'k1',
        markedByUid: 'k1',
        completedAt: 10,
        undoneAt: null,
        undoneByUid: null,
      });
    });

    // Sibling k2 is still allowed
    await assertSucceeds(
      setDoc(doc(k2Db, `households/h1/taskCompletions/${today}_t1`), {
        id: `${today}_t1`,
        taskId: 't1',
        categoryId: 'c_gen',
        assignedKidId: null,
        date: today,
        status: 'completed',
        completedByUid: 'k2',
        markedByUid: 'k2',
        completedAt: 20,
        undoneAt: null,
        undoneByUid: null,
      })
    );
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await deleteDoc(doc(ctx.firestore(), `households/h1/taskCompletions/${today}_t1`));
    });

    // Home Manager p1 override is allowed
    await assertSucceeds(
      setDoc(doc(p1Db, `households/h1/taskCompletions/${today}_t1`), {
        id: `${today}_t1`,
        taskId: 't1',
        categoryId: 'c_gen',
        assignedKidId: null,
        date: today,
        status: 'completed',
        completedByUid: 'p1',
        markedByUid: 'p1',
        completedAt: 20,
        undoneAt: null,
        undoneByUid: null,
      })
    );
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await deleteDoc(doc(ctx.firestore(), `households/h1/taskCompletions/${today}_t1`));
    });

    // Marking day -2 as undone breaks k1's streak -> k1 allowed
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const d2 = shiftIsoDate(today, -2);
      await updateDoc(doc(ctx.firestore(), `households/h1/taskCompletions/${d2}_t1`), {
        status: 'undone',
      });
    });
    await assertSucceeds(
      setDoc(doc(k1Db, `households/h1/taskCompletions/${today}_t1`), {
        id: `${today}_t1`,
        taskId: 't1',
        categoryId: 'c_gen',
        assignedKidId: null,
        date: today,
        status: 'completed',
        completedByUid: 'k1',
        markedByUid: 'k1',
        completedAt: 20,
        undoneAt: null,
        undoneByUid: null,
      })
    );

    // Personal task t_p1 completed 3 consecutive prior days -> still allowed for k1
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      for (const offset of [1, 2, 3]) {
        const d = shiftIsoDate(today, -offset);
        await setDoc(doc(db, `households/h1/taskCompletions/${d}_t_p1`), {
          id: `${d}_t_p1`,
          taskId: 't_p1',
          categoryId: 'c_k1',
          assignedKidId: 'k1',
          date: d,
          status: 'completed',
          completedByUid: 'k1',
          markedByUid: 'k1',
          completedAt: 10,
          undoneAt: null,
          undoneByUid: null,
        });
      }
    });
    await assertSucceeds(
      setDoc(doc(k1Db, `households/h1/taskCompletions/${today}_t_p1`), {
        id: `${today}_t_p1`,
        taskId: 't_p1',
        categoryId: 'c_k1',
        assignedKidId: 'k1',
        date: today,
        status: 'completed',
        completedByUid: 'k1',
        markedByUid: 'k1',
        completedAt: 20,
        undoneAt: null,
        undoneByUid: null,
      })
    );
  });

  it('computes prior dates accurately on shifted isTodayWindow (±14h) boundary dates', async () => {
    const k1Db = testEnv
      .authenticatedContext('k1', { email: 'kid1@family.test' })
      .firestore();
    const shiftedToday = shiftedTodayWindowStr();

    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      for (const offset of [1, 2, 3]) {
        const d = shiftIsoDate(shiftedToday, -offset);
        await setDoc(doc(db, `households/h1/taskCompletions/${d}_t1`), {
          id: `${d}_t1`,
          taskId: 't1',
          categoryId: 'c_gen',
          assignedKidId: null,
          date: d,
          status: 'completed',
          completedByUid: 'k1',
          markedByUid: 'k1',
          completedAt: 10,
          undoneAt: null,
          undoneByUid: null,
        });
      }
    });

    await assertFails(
      setDoc(doc(k1Db, `households/h1/taskCompletions/${shiftedToday}_t1`), {
        id: `${shiftedToday}_t1`,
        taskId: 't1',
        categoryId: 'c_gen',
        assignedKidId: null,
        date: shiftedToday,
        status: 'completed',
        completedByUid: 'k1',
        markedByUid: 'k1',
        completedAt: 20,
        undoneAt: null,
        undoneByUid: null,
      })
    );
  });
});
