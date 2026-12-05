# Consecutive-Day Task Cooldown Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Prevent kids from completing the same shared family (General) task more than a household-configurable number of consecutive calendar days (default `3`, range `0–30`) across UI, transactions, and Firestore Security Rules.

**Architecture:** Keep `taskCompletions` as the single source of truth without new collections or cached counters. Widen `/today` and Family Dashboard completion subscriptions to `[today - limit, today]`, compute cooldown streaks in a pure domain module (`src/domain/consecutiveLimit.ts`) consumed by visibility/celebration/analytics, enforce `1–30` atomically inside `completeTaskTransactional`, and enforce `1–5` server-side in `firestore.rules` (verifying `taskTemplates` → `categories` within the 10-read cap).

**Tech Stack:** TypeScript 5.7, React 19, Vite 6, Tailwind CSS 4, Firebase Firestore v11, Vitest 3, `@firebase/rules-unit-testing` 4, Firebase Emulator Suite.

**Spec:** `docs/plans/2026-12-05-consecutive-day-task-cooldown-design.md`

## Global Constraints

- Applies strictly to shared family (**General**) tasks (`category.assignedKidId === null`); personal (1-kid) tasks are never locked.
- Streak counts **consecutive calendar days** (`date - 1`, `date - 2`, …, `date - limit`) where `status === 'completed'` and `completedByUid === kidUid`; `'undone'` or another user's completion breaks the streak.
- Household setting `maxConsecutiveTaskDays` defaults to `3` when missing/undefined/null/NaN, clamps to integer `[0, 30]`, and `0` disables the limit.
- Home Managers can always override cooldown-locked tasks; on `/today`, manager shared-task completion keeps existing attribution (`completedByUid = profile.uid`).
- Firestore Security Rules have no loops and a hard 10-document-access cap per request; rules enforce `1–5` days (max 9 accesses) and allow `0` or `6–30` (enforced by transaction + UI).
- All new user-facing copy must be added to both `src/i18n/defaults/en.ts` and `src/i18n/defaults/he.ts` and work in RTL.
- Do not deploy to cloud or push to git remote; commit locally per task.

## Review Focus

1. **Legacy households missing `maxConsecutiveTaskDays`:** Existing Firestore household docs without the field must default to `3` (not `0` or rule crash) across domain helpers, `completeTaskTransactional`, and `firestore.rules`. (Pinned in Tasks 1, 3, 4.)
2. **Client payload spoofing in `firestore.rules`:** A kid sending `assignedKidId: 'k1'` or a personal `categoryId` while completing a General task must still be blocked because rules inspect `taskTemplates/{taskId}` → `categories/{categoryId}`. (Pinned in Task 4.)
3. **Multi-day `completions` leaking into `already_completed` toast on `/today`:** Widening `TodayPage` completions to `[today - limit, today]` must filter `c.date === todayDateStr && c.taskId === item.task.id` so a conflict toast never cites a previous day's completer. (Pinned in Task 5.)
4. **`maxConsecutiveTaskDays` above rules cap (`6..30`):** Rules must short-circuit cleanly without exceeding 10 reads when `limit > 5`, while `completeTaskTransactional` still blocks kids at `limit = 6`..`30`. (Pinned in Tasks 3, 4.)
5. **Calendar & `isTodayWindow` boundaries:** Lookback dates across month/year/leap-year edges (`2025-01-01`, `2024-03-01`) and `isTodayWindow` `±14h` dates in rules must compute exact prior calendar days without off-by-one drift. (Pinned in Tasks 1, 4.)

---

## File Structure

- `src/types/models.ts` — Add optional `maxConsecutiveTaskDays?: number` to `Household`.
- `src/domain/consecutiveLimit.ts` *(new)* — Pure streak/cooldown/bounds/lookback module.
- `src/domain/celebration.ts` — Accept optional `lockedGeneralTaskIds?: ReadonlySet<string>`.
- `src/domain/taskVisibility.ts` — Expose `isCooldownLocked`, `priorConsecutiveDays`, `canComplete` on `VisibleTaskItem` and wire `lockedGeneralTaskIds` to celebration.
- `src/domain/analytics.ts` — Accept optional `maxConsecutiveTaskDays` in `computeFamilyDaySnapshot` and pass per-kid `lockedGeneralTaskIds` to celebration.
- `src/services/householdService.ts` — Persist `maxConsecutiveTaskDays` in `createHousehold` and allow patching it in `updateHouseholdSettings`.
- `src/services/taskService.ts` — Enforce consecutive-day cooldown (`1–30`) for kids inside `completeTaskTransactional`, returning `'completed' | 'already_completed' | 'cooldown_locked'`.
- `scripts/seed-emulator.mjs` — Seed `maxConsecutiveTaskDays: 3` on `demo-family`.
- `firestore.rules` — Validate `maxConsecutiveTaskDays` (`0..30` int) on households and enforce `1–5` day General-task cooldown for kids on `create` and `undone -> completed` `update`.
- `src/i18n/defaults/en.ts` & `src/i18n/defaults/he.ts` — English + Hebrew copy for settings, kid badge, manager override notice, and cooldown toast.
- `src/pages/TodayPage.tsx` — Lookback subscription, `canComplete` guard, date-filtered `already_completed` toast, `'cooldown_locked'` toast, locked kid card UI, manager override notice.
- `src/pages/FamilyDashboardPage.tsx` — Lookback subscription and pass `maxConsecutiveTaskDays` to `computeFamilyDaySnapshot`.
- `src/pages/ManageHouseholdPage.tsx` — `maxConsecutiveTaskDays` input (`0–30`) with quick presets (`0`, `2`, `3`, `5`) in Settings & trash tab.
- `vitest.config.ts` — Include `src/**/*.test.tsx` so React component tests run under `npm test`.

---

### Task 1: Household Model & Consecutive-Day Domain Module

**Files:**
- Modify: `src/types/models.ts:34-44`
- Create: `src/domain/consecutiveLimit.ts`
- Test: `src/domain/__tests__/consecutiveLimit.test.ts`

**Interfaces:**
- Consumes: `shiftDate(dateStr: string, deltaDays: number): string` from `src/domain/dateUtils.ts`; `TaskCompletion` from `src/types/models.ts`.
- Produces:
  - `Household.maxConsecutiveTaskDays?: number` in `src/types/models.ts`
  - `DEFAULT_MAX_CONSECUTIVE_TASK_DAYS = 3`
  - `MAX_CONSECUTIVE_TASK_DAYS_UPPER_BOUND = 30`
  - `resolveMaxConsecutiveTaskDays(value?: number | null): number`
  - `getLookbackStartDate(dateStr: string, maxConsecutiveDays: number): string`
  - `countPriorConsecutiveDays(input: { taskId: string; kidUid: string; dateStr: string; completions: TaskCompletion[]; maxDaysToCheck: number }): number`
  - `isTaskOnConsecutiveCooldown(input: { taskId: string; isGeneral: boolean; kidUid: string; dateStr: string; completions: TaskCompletion[]; maxConsecutiveTaskDays?: number | null }): { isLocked: boolean; priorConsecutiveDays: number; limit: number }`

- [ ] **Step 1: Write the failing unit tests in `src/domain/__tests__/consecutiveLimit.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MAX_CONSECUTIVE_TASK_DAYS,
  MAX_CONSECUTIVE_TASK_DAYS_UPPER_BOUND,
  countPriorConsecutiveDays,
  getLookbackStartDate,
  isTaskOnConsecutiveCooldown,
  resolveMaxConsecutiveTaskDays,
} from '../consecutiveLimit';
import { TaskCompletion } from '../../types/models';

const makeComp = (
  date: string,
  taskId: string,
  completedByUid: string,
  status: 'completed' | 'undone' = 'completed'
): TaskCompletion => ({
  id: `${date}_${taskId}`,
  taskId,
  categoryId: 'gen',
  assignedKidId: null,
  date,
  status,
  completedByUid,
  markedByUid: completedByUid,
  completedAt: 100,
  undoneAt: status === 'undone' ? 200 : null,
  undoneByUid: status === 'undone' ? completedByUid : null,
});

describe('resolveMaxConsecutiveTaskDays', () => {
  it('defaults missing/null/NaN values to 3 and clamps to [0, 30]', () => {
    expect(DEFAULT_MAX_CONSECUTIVE_TASK_DAYS).toBe(3);
    expect(MAX_CONSECUTIVE_TASK_DAYS_UPPER_BOUND).toBe(30);
    expect(resolveMaxConsecutiveTaskDays(undefined)).toBe(3);
    expect(resolveMaxConsecutiveTaskDays(null)).toBe(3);
    expect(resolveMaxConsecutiveTaskDays(Number.NaN)).toBe(3);
    expect(resolveMaxConsecutiveTaskDays(0)).toBe(0);
    expect(resolveMaxConsecutiveTaskDays(-4)).toBe(0);
    expect(resolveMaxConsecutiveTaskDays(4.9)).toBe(4);
    expect(resolveMaxConsecutiveTaskDays(50)).toBe(30);
  });
});

describe('getLookbackStartDate', () => {
  it('shifts across month, year, and leap-year boundaries and returns dateStr for 0', () => {
    expect(getLookbackStartDate('2026-12-05', 0)).toBe('2026-12-05');
    expect(getLookbackStartDate('2025-01-01', 3)).toBe('2024-12-29');
    expect(getLookbackStartDate('2024-03-01', 3)).toBe('2024-02-27');
  });
});

describe('isTaskOnConsecutiveCooldown', () => {
  it('follows the exact 5-day lifecycle for default limit 3', () => {
    const c1 = makeComp('2026-12-01', 't1', 'k1');
    const c2 = makeComp('2026-12-02', 't1', 'k1');
    const c3 = makeComp('2026-12-03', 't1', 'k1');

    expect(
      isTaskOnConsecutiveCooldown({
        taskId: 't1',
        isGeneral: true,
        kidUid: 'k1',
        dateStr: '2026-12-01',
        completions: [],
      })
    ).toEqual({ isLocked: false, priorConsecutiveDays: 0, limit: 3 });

    expect(
      isTaskOnConsecutiveCooldown({
        taskId: 't1',
        isGeneral: true,
        kidUid: 'k1',
        dateStr: '2026-12-03',
        completions: [c1, c2],
      })
    ).toEqual({ isLocked: false, priorConsecutiveDays: 2, limit: 3 });

    expect(
      isTaskOnConsecutiveCooldown({
        taskId: 't1',
        isGeneral: true,
        kidUid: 'k1',
        dateStr: '2026-12-04',
        completions: [c1, c2, c3],
      })
    ).toEqual({ isLocked: true, priorConsecutiveDays: 3, limit: 3 });

    // Day 5: gap on Day 4 resets streak to 0
    expect(
      isTaskOnConsecutiveCooldown({
        taskId: 't1',
        isGeneral: true,
        kidUid: 'k1',
        dateStr: '2026-12-05',
        completions: [c1, c2, c3],
      })
    ).toEqual({ isLocked: false, priorConsecutiveDays: 0, limit: 3 });
  });

  it('never locks personal tasks or when limit is 0', () => {
    const comps = [
      makeComp('2026-12-01', 't1', 'k1'),
      makeComp('2026-12-02', 't1', 'k1'),
      makeComp('2026-12-03', 't1', 'k1'),
    ];
    expect(
      isTaskOnConsecutiveCooldown({
        taskId: 't1',
        isGeneral: false,
        kidUid: 'k1',
        dateStr: '2026-12-04',
        completions: comps,
      }).isLocked
    ).toBe(false);
    expect(
      isTaskOnConsecutiveCooldown({
        taskId: 't1',
        isGeneral: true,
        kidUid: 'k1',
        dateStr: '2026-12-04',
        completions: comps,
        maxConsecutiveTaskDays: 0,
      })
    ).toEqual({ isLocked: false, priorConsecutiveDays: 0, limit: 0 });
  });

  it('breaks streak on undone completion, sibling completion, or weekend gap, and respects custom limits', () => {
    // Undone on Day 2 breaks streak
    expect(
      countPriorConsecutiveDays({
        taskId: 't1',
        kidUid: 'k1',
        dateStr: '2026-12-04',
        completions: [
          makeComp('2026-12-01', 't1', 'k1'),
          makeComp('2026-12-02', 't1', 'k1', 'undone'),
          makeComp('2026-12-03', 't1', 'k1'),
        ],
        maxDaysToCheck: 3,
      })
    ).toBe(1);

    // Sibling on Day 2 breaks k1 streak
    expect(
      countPriorConsecutiveDays({
        taskId: 't1',
        kidUid: 'k1',
        dateStr: '2026-12-04',
        completions: [
          makeComp('2026-12-01', 't1', 'k1'),
          makeComp('2026-12-02', 't1', 'k2'),
          makeComp('2026-12-03', 't1', 'k1'),
        ],
        maxDaysToCheck: 3,
      })
    ).toBe(1);

    // Weekend gap (Wed/Thu/Fri -> Mon) resets calendar streak
    expect(
      isTaskOnConsecutiveCooldown({
        taskId: 't1',
        isGeneral: true,
        kidUid: 'k1',
        dateStr: '2026-12-07', // Monday
        completions: [
          makeComp('2026-12-02', 't1', 'k1'),
          makeComp('2026-12-03', 't1', 'k1'),
          makeComp('2026-12-04', 't1', 'k1'),
        ],
        maxConsecutiveTaskDays: 3,
      }).isLocked
    ).toBe(false);

    // Custom limit 1 locks after 1 prior day; custom limit 2 unlocks after 1, locks after 2
    expect(
      isTaskOnConsecutiveCooldown({
        taskId: 't1',
        isGeneral: true,
        kidUid: 'k1',
        dateStr: '2026-12-02',
        completions: [makeComp('2026-12-01', 't1', 'k1')],
        maxConsecutiveTaskDays: 1,
      }).isLocked
    ).toBe(true);
    expect(
      isTaskOnConsecutiveCooldown({
        taskId: 't1',
        isGeneral: true,
        kidUid: 'k1',
        dateStr: '2026-12-02',
        completions: [makeComp('2026-12-01', 't1', 'k1')],
        maxConsecutiveTaskDays: 2,
      }).isLocked
    ).toBe(false);

    // Year boundary streak count (Dec 29, 30, 31 -> Jan 1 locked)
    expect(
      isTaskOnConsecutiveCooldown({
        taskId: 't1',
        isGeneral: true,
        kidUid: 'k1',
        dateStr: '2025-01-01',
        completions: [
          makeComp('2024-12-29', 't1', 'k1'),
          makeComp('2024-12-30', 't1', 'k1'),
          makeComp('2024-12-31', 't1', 'k1'),
        ],
        maxConsecutiveTaskDays: 3,
      })
    ).toEqual({ isLocked: true, priorConsecutiveDays: 3, limit: 3 });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/domain/__tests__/consecutiveLimit.test.ts`
Expected: FAIL because `../consecutiveLimit` does not exist.

- [ ] **Step 3: Add `maxConsecutiveTaskDays?: number` to `Household` in `src/types/models.ts` and implement `src/domain/consecutiveLimit.ts`**

Add `maxConsecutiveTaskDays?: number;` to `Household` in `src/types/models.ts` (between `timezone` and `createdByUid`).
Implement the exported constants and functions in `src/domain/consecutiveLimit.ts` matching the **Interfaces** block above, indexing `completions` by `${c.date}_${c.taskId}` inside `countPriorConsecutiveDays` and stepping `i = 1..maxDaysToCheck` via `shiftDate(dateStr, -i)` until the first gap.

- [ ] **Step 4: Run tests and typecheck to verify Task 1 passes**

Run: `npx vitest run src/domain/__tests__/consecutiveLimit.test.ts && npm run typecheck`
Expected: All tests PASS and `tsc -b` exits 0.

- [ ] **Step 5: Commit Task 1**

```bash
git add src/types/models.ts src/domain/consecutiveLimit.ts src/domain/__tests__/consecutiveLimit.test.ts
git commit -m "feat: add consecutive-day task cooldown domain logic"
```

---

### Task 2: Celebration, Kid Day View Visibility & Family Snapshot Analytics

**Files:**
- Modify: `src/domain/celebration.ts:1-58`
- Modify: `src/domain/taskVisibility.ts:1-142`
- Modify: `src/domain/analytics.ts:124-214`
- Test: `src/domain/__tests__/celebration.test.ts`
- Test: `src/domain/__tests__/taskVisibility.test.ts`
- Test: `src/domain/__tests__/analytics.test.ts`

**Interfaces:**
- Consumes: `isTaskOnConsecutiveCooldown` from `src/domain/consecutiveLimit.ts`.
- Produces:
  - `CelebrationInput.lockedGeneralTaskIds?: ReadonlySet<string>` in `src/domain/celebration.ts`
  - `VisibleTaskItem` gains `isCooldownLocked: boolean`, `priorConsecutiveDays: number`, `canComplete: boolean` in `src/domain/taskVisibility.ts`
  - `BuildKidDayViewInput.maxConsecutiveTaskDays?: number` in `src/domain/taskVisibility.ts`
  - `computeFamilyDaySnapshot` input gains `maxConsecutiveTaskDays?: number` in `src/domain/analytics.ts`

- [ ] **Step 1: Add failing tests in `celebration.test.ts`, `taskVisibility.test.ts`, and `analytics.test.ts`**

In `src/domain/__tests__/celebration.test.ts`, add two tests:
```ts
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
```

In `src/domain/__tests__/taskVisibility.test.ts`, add tests verifying:
- With `t_gen` completed by `kid1` on `2026-12-01`, `2026-12-02`, `2026-12-03` and `dateStr: '2026-12-04'`:
  - `kid1` view has `activeGeneral[0]` with `isCooldownLocked: true`, `priorConsecutiveDays: 3`, `canComplete: false`, and `completedToday` is empty (lookback completions do not leak into today).
  - `kid2` view has `activeGeneral[0]` with `isCooldownLocked: false`, `priorConsecutiveDays: 0`, `canComplete: true`.
  - `home_manager` previewing `kid1` has `activeGeneral[0]` with `isCooldownLocked: true`, `priorConsecutiveDays: 3`, `canComplete: true`.
  - `t_k1` (personal) completed by `kid1` on `2026-12-01..03` still has `isCooldownLocked: false`, `canComplete: true` on `2026-12-04`.
  - When `kid1` also completes `t_k1` on `2026-12-04` and `t_gen` is cooldown-locked, `celebrationUnlocked === true`.

In `src/domain/__tests__/analytics.test.ts`, add a test verifying:
- On `dateStr: '2026-12-04'`, when `k1` completed `t_g` on `2026-12-01..03` and completed `t_p` on `2026-12-04`:
  - `computeFamilyDaySnapshot` with `maxConsecutiveTaskDays: undefined` (default 3) has `snap.kids[0].celebrationUnlocked === true`.
  - `computeFamilyDaySnapshot` with `maxConsecutiveTaskDays: 0` (limit disabled) has `snap.kids[0].celebrationUnlocked === false`.

- [ ] **Step 2: Run domain tests to verify the new assertions fail**

Run: `npx vitest run src/domain/__tests__/celebration.test.ts src/domain/__tests__/taskVisibility.test.ts src/domain/__tests__/analytics.test.ts`
Expected: FAIL on the new tests.

- [ ] **Step 3: Update `celebration.ts`, `taskVisibility.ts`, and `analytics.ts`**

- `src/domain/celebration.ts`: Add `lockedGeneralTaskIds?: ReadonlySet<string>` to `CelebrationInput`. When `!comp`, increment `uncompletedGeneral` only if `!lockedGeneralTaskIds?.has(g.id)`.
- `src/domain/taskVisibility.ts`: Accept `maxConsecutiveTaskDays?: number` in `BuildKidDayViewInput`. For each scheduled task, compute cooldown via `isTaskOnConsecutiveCooldown` (when `!isCompleted`), populate `isCooldownLocked`, `priorConsecutiveDays`, and `canComplete = !isCompleted && (!isCooldownLocked || viewerRole === 'home_manager')`, collect `lockedGeneralTaskIds` for locked uncompleted General tasks, and pass it to `isCelebrationUnlocked`.
- `src/domain/analytics.ts`: Accept `maxConsecutiveTaskDays?: number` in `computeFamilyDaySnapshot`. For each kid snapshot, compute `lockedGeneralTaskIds` for uncompleted `generalTasks` using `isTaskOnConsecutiveCooldown` against the full `completions` array (not `dayCompletions`), and pass `lockedGeneralTaskIds` to `isCelebrationUnlocked`.

- [ ] **Step 4: Run all domain unit tests and typecheck**

Run: `npm test && npm run typecheck`
Expected: All domain tests PASS and `tsc -b` exits 0.

- [ ] **Step 5: Commit Task 2**

```bash
git add src/domain/celebration.ts src/domain/taskVisibility.ts src/domain/analytics.ts src/domain/__tests__/celebration.test.ts src/domain/__tests__/taskVisibility.test.ts src/domain/__tests__/analytics.test.ts
git commit -m "feat: integrate cooldown lock into visibility, celebration, and analytics"
```

---

### Task 3: Household & Task Services + Emulator Seed

**Files:**
- Modify: `src/services/householdService.ts:17-83`
- Modify: `src/services/taskService.ts:283-344`
- Modify: `scripts/seed-emulator.mjs:110-120`
- Test: `src/services/__tests__/taskService.test.ts`

**Interfaces:**
- Consumes: `resolveMaxConsecutiveTaskDays` from `src/domain/consecutiveLimit.ts`; `shiftDate` from `src/domain/dateUtils.ts`; `UserRole` from `src/types/models.ts`.
- Produces:
  - `createHousehold(input: { ...; maxConsecutiveTaskDays?: number }): Promise<Household>` in `src/services/householdService.ts`
  - `updateHouseholdSettings(householdId, patch: Partial<Pick<Household, 'name' | 'defaultLang' | 'workweekDays' | 'timezone' | 'maxConsecutiveTaskDays'>>, actor)` in `src/services/householdService.ts`
  - `completeTaskTransactional(input: { householdId: string; task: TaskTemplate; category: Category; date: string; actor: { uid: string; displayName: string }; completedForUid?: string; actorRole?: UserRole }): Promise<'completed' | 'already_completed' | 'cooldown_locked'>` in `src/services/taskService.ts`

- [ ] **Step 1: Write failing service unit tests in `src/services/__tests__/taskService.test.ts`**

Mock `firebase/firestore` (`doc`, `runTransaction`) and `./auditService` (`logAuditEvent`) with `vi.mock`, using an in-memory map of Firestore paths so `tx.get`, `tx.set`, and `tx.update` operate against controlled fixture docs. Assert:
1. Kid completing General task on Day 4 when household doc omits `maxConsecutiveTaskDays` (defaults to `3`) returns `'cooldown_locked'`, writes nothing, and logs no audit event.
2. Kid completing General task on Day 7 when `maxConsecutiveTaskDays: 6` (above Firestore rules cap) returns `'cooldown_locked'` and writes nothing.
3. Kid completing General task on Day 4 when Day 2 was `'undone'`, or when `maxConsecutiveTaskDays: 0`, or when completing a personal task (`category.assignedKidId === 'k1'`) returns `'completed'` and calls `tx.set`.
4. Home Manager (`actorRole: 'home_manager'`) completing General task on Day 4 returns `'completed'` without blocking even when prior 3 days were completed by `k1` or `p1`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/services/__tests__/taskService.test.ts`
Expected: FAIL (`completeTaskTransactional` currently returns `'completed'` instead of `'cooldown_locked'`).

- [ ] **Step 3: Update `householdService.ts`, `taskService.ts`, and `scripts/seed-emulator.mjs`**

- `src/services/householdService.ts`:
  - In `createHousehold`, accept optional `maxConsecutiveTaskDays?: number` and persist `maxConsecutiveTaskDays: resolveMaxConsecutiveTaskDays(input.maxConsecutiveTaskDays)`.
  - In `updateHouseholdSettings`, widen `patch` union to include `'maxConsecutiveTaskDays'` and normalize via `resolveMaxConsecutiveTaskDays` if `'maxConsecutiveTaskDays' in patch`.
- `src/services/taskService.ts`:
  - In `completeTaskTransactional`, accept optional `actorRole?: UserRole` and return `Promise<'completed' | 'already_completed' | 'cooldown_locked'>`.
  - Inside `runTransaction` (after checking today's doc for `'already_completed'`): if `actorRole === 'kid'` and `category.assignedKidId === null`, read `households/{householdId}` to resolve `limit = resolveMaxConsecutiveTaskDays(hhSnap.data()?.maxConsecutiveTaskDays)`. If `limit > 0`, fetch prior completion refs `${shiftDate(date, -i)}_${task.id}` for `i = 1..limit` with `Promise.all`; if every snapshot exists with `status === 'completed'` and `completedByUid === (completedForUid ?? actor.uid)`, return `'cooldown_locked' as const` without writing.
- `scripts/seed-emulator.mjs`: Add `maxConsecutiveTaskDays: 3` to the `households/${hid}` payload.

- [ ] **Step 4: Run tests and typecheck**

Run: `npm test && npm run typecheck`
Expected: All tests PASS and `tsc -b` exits 0.

- [ ] **Step 5: Commit Task 3**

```bash
git add src/services/householdService.ts src/services/taskService.ts src/services/__tests__/taskService.test.ts scripts/seed-emulator.mjs
git commit -m "feat: enforce consecutive-day cooldown in services and seed household setting"
```

---

### Task 4: Firestore Security Rules & Emulator Rules Tests

**Files:**
- Modify: `firestore.rules:53-70,210-266`
- Test: `tests/rules/firestore.rules.test.ts`

**Interfaces:**
- Consumes: `households/{hid}.maxConsecutiveTaskDays`, `taskTemplates/{taskId}.categoryId`, `categories/{catId}.assignedKidId`, `taskCompletions/{date}_{taskId}`.
- Produces:
  - Household validation helper `validConsecutiveDaysSetting(data)` on `/households/{hid}` `create` and `update`.
  - Cooldown enforcement helper `notOnConsecutiveCooldown(hid, taskId, dateStr)` on `/households/{hid}/taskCompletions/{completionId}` for `isKid(hid)` on `create` and `undone -> completed` `update`.

- [ ] **Step 1: Add failing emulator security rules tests in `tests/rules/firestore.rules.test.ts`**

Add tests inside `describe('Firestore Security Rules', ...)` (also seeding a personal category `c_k1` with `assignedKidId: 'k1'` and personal task `t_p1` in a helper or `beforeEach`):
1. **Household validation:** `p1` updating `households/h1` with `maxConsecutiveTaskDays: 0`, `3`, `30` succeeds; `-1`, `31`, `2.5`, `'3'` fail.
2. **Default limit (`maxConsecutiveTaskDays` omitted on `h1`):** After `k1` completes General `t1` on `today - 3`, `today - 2`, `today - 1`, `k1` is **denied** on `create` for `today`, and also **denied** on `undone -> completed` `update` for `today`.
3. **Payload spoofing blocked:** With the same 3-day streak on General `t1`, `k1` attempting `create` with spoofed `assignedKidId: 'k1'` and `categoryId: 'c_k1'` is still **denied**.
4. **Custom limits (`1`, `2`, `5`) and above-cap (`6`, `30`) & off (`0`):**
   - With `maxConsecutiveTaskDays: 1` and 1 prior day, `k1` is **denied**.
   - With `maxConsecutiveTaskDays: 2` and 2 prior days, `k1` is **denied** (and **allowed** with 1 prior day).
   - With `maxConsecutiveTaskDays: 5` and 5 prior days, `k1` is **denied** (proves 9-read budget stays under 10-read cap).
   - With `maxConsecutiveTaskDays: 6` or `30` and 6 prior days, `k1` is **allowed** by rules without a rule-evaluation read-limit error.
   - With `maxConsecutiveTaskDays: 0` and 3 prior days, `k1` is **allowed**.
5. **Streak breaks & exemptions:**
   - Gap on `today - 1` (Day 5 scenario: completions on `today - 4`, `-3`, `-2`) → `k1` **allowed**.
   - Sibling `k2` completed `today - 2` → `k1` **allowed**; `k2` **allowed** even when `k1` has a 3-day streak.
   - `today - 2` has `status: 'undone'` → `k1` **allowed**.
   - Personal task `t_p1` completed 3 consecutive days by `k1` → `k1` **allowed**.
   - Home Manager `p1` overriding `t1` on `today` after `k1`'s 3-day streak → **allowed**.
6. **`isTodayWindow` `±14h` boundary:** Compute `shiftedToday = formatUtcDate(now + 14h)` (if different from `todayUtcStr()`, or use `now - 14h` which always differs from at least one of UTC today or `+14h` — pick whichever of `±14h` differs from `todayUtcStr()`), seed 3 prior calendar days relative to `shiftedToday`, and verify `k1` is **denied** for `shiftedToday`.

- [ ] **Step 2: Run rules tests to verify the new tests fail**

Run: `npm run test:rules`
Expected: FAIL on the new cooldown and setting-validation tests.

- [ ] **Step 3: Implement rules helpers and checks in `firestore.rules`**

Add helpers in `firestore.rules`:
- `validConsecutiveDaysSetting(data)`: returns `!('maxConsecutiveTaskDays' in data) || (data.maxConsecutiveTaskDays is int && data.maxConsecutiveTaskDays >= 0 && data.maxConsecutiveTaskDays <= 30)`. Apply to `/households/{hid}` `create` and `update`.
- `todayWindowBaseTs(dateStr)`: returns `request.time` if `dateStr == formatUtcDate(request.time)`, else `request.time - duration.value(14, 'h')` if `dateStr == formatUtcDate(request.time - duration.value(14, 'h'))`, else `request.time + duration.value(14, 'h')`.
- `priorDateStr(baseTs, daysAgo)`: `formatUtcDate(baseTs - duration.value(daysAgo * 24, 'h'))`.
- `completedByMeOn(hid, taskId, dStr)`: checks `let p = /databases/$(database)/documents/households/$(hid)/taskCompletions/$(dStr + '_' + taskId); return exists(p) && get(p).data.status == 'completed' && get(p).data.completedByUid == request.auth.uid;`.
- `householdCooldownLimit(hid)`: reads `/households/$(hid).data`; returns `('maxConsecutiveTaskDays' in data && data.maxConsecutiveTaskDays is int) ? data.maxConsecutiveTaskDays : 3`.
- `isGeneralTask(hid, taskId)`: reads `taskTemplates/$(taskId)` (if missing, returns `false`), then reads `categories/$(task.categoryId)` and returns `exists(...) && cat.assignedKidId == null`.
- `notOnConsecutiveCooldown(hid, taskId, dateStr)`:
  - Read `limit = householdCooldownLimit(hid)`. If `limit <= 0 || limit > 5`, return `true` immediately (short-circuits before extra reads).
  - If `!isGeneralTask(hid, taskId)`, return `true`.
  - Compute `baseTs = todayWindowBaseTs(dateStr)`.
  - Return `!(completedByMeOn(hid, taskId, priorDateStr(baseTs, 1)) && (limit < 2 || completedByMeOn(hid, taskId, priorDateStr(baseTs, 2))) && (limit < 3 || completedByMeOn(hid, taskId, priorDateStr(baseTs, 3))) && (limit < 4 || completedByMeOn(hid, taskId, priorDateStr(baseTs, 4))) && (limit < 5 || completedByMeOn(hid, taskId, priorDateStr(baseTs, 5))))`.
- Wire `notOnConsecutiveCooldown(hid, request.resource.data.taskId, request.resource.data.date)` into `isKid(hid)` branches of `/households/{hid}/taskCompletions/{completionId}` `create` and `undone -> completed` `update`.

- [ ] **Step 4: Run emulator rules tests**

Run: `npm run test:rules`
Expected: All rules tests PASS (zero read-cap errors).

- [ ] **Step 5: Commit Task 4**

```bash
git add firestore.rules tests/rules/firestore.rules.test.ts
git commit -m "feat: enforce consecutive-day cooldown in Firestore security rules"
```

---

### Task 5: Localization & UI (`TodayPage`, `FamilyDashboardPage`, `ManageHouseholdPage`)

**Files:**
- Modify: `vitest.config.ts:5-8`
- Modify: `src/i18n/defaults/en.ts:61-78,143-154`
- Modify: `src/i18n/defaults/he.ts:61-78,143-154`
- Modify: `src/pages/TodayPage.tsx:1-205`
- Modify: `src/pages/FamilyDashboardPage.tsx:12-45`
- Modify: `src/pages/ManageHouseholdPage.tsx:100-115,270-288,650-702`
- Test: `src/pages/__tests__/TodayPage.cooldown.test.tsx`

**Interfaces:**
- Consumes: `resolveMaxConsecutiveTaskDays`, `getLookbackStartDate` from `src/domain/consecutiveLimit.ts`; `VisibleTaskItem` (`isCooldownLocked`, `priorConsecutiveDays`, `canComplete`) from `src/domain/taskVisibility.ts`; `computeFamilyDaySnapshot(..., maxConsecutiveTaskDays)` from `src/domain/analytics.ts`; `completeTaskTransactional(..., actorRole)` returning `'completed' | 'already_completed' | 'cooldown_locked'` from `src/services/taskService.ts`; `updateHouseholdSettings(..., { maxConsecutiveTaskDays })` from `src/services/householdService.ts`.
- Produces:
  - Translation keys in both `en.ts` and `he.ts`:
    - `manage.maxConsecutiveDaysLabel`
    - `manage.maxConsecutiveDaysHelp`
    - `manage.maxConsecutiveDaysUnlimited`
    - `manage.maxConsecutiveDaysDefault`
    - `today.cooldownKidBadge` (uses `{count}`)
    - `today.cooldownKidNotice`
    - `today.cooldownManagerNotice` (uses `{name}`, `{count}`)
    - `today.cooldownToast`

- [ ] **Step 1: Enable `.test.tsx` in `vitest.config.ts` and write failing UI tests in `src/pages/__tests__/TodayPage.cooldown.test.tsx`**

Update `vitest.config.ts` `include` to `['src/**/*.test.{ts,tsx}', 'tests/**/*.test.ts']`. Start `src/pages/__tests__/TodayPage.cooldown.test.tsx` with `// @vitest-environment jsdom` and use `@testing-library/react` + Vitest mocking `useAuth`, `useHousehold`, `useI18n` (using `EN_DEFAULTS` interpolation), and `taskService` (`subscribeCompletionsForDateRange`, `subscribeCommentsForDate`, `completeTaskTransactional`). Assert:
1. `TodayPage` subscribes with `startDate = getLookbackStartDate(todayDateStr, 3)` (i.e. 3 days before today) and `endDate = todayDateStr`.
2. **Kid view (locked):** When `k1` has 3 consecutive prior days on General task `t_gen`, the card shows the cooldown badge/notice and **Mark as done** is `disabled`; clicking does not call `completeTaskTransactional`.
3. **Manager preview (override):** When `home_manager` (`p1`) previews `k1`, the card shows the manager override notice mentioning `Daniel` and **Mark as done** is enabled; clicking calls `completeTaskTransactional` with `completedForUid: 'p1'` (manager attribution) and `actorRole: 'home_manager'`.
4. **`already_completed` multi-day filtering:** When `completions` contains `k1` completing `t_gen` yesterday AND `k2` completing `t_gen` today, and `completeTaskTransactional` resolves to `'already_completed'`, the toast names `Maya` (`k2`), **not** `Daniel` (`k1`).
5. **`cooldown_locked` toast:** When `completeTaskTransactional` resolves to `'cooldown_locked'`, the cooldown toast message is displayed.

- [ ] **Step 2: Run UI test to verify it fails**

Run: `npx vitest run src/pages/__tests__/TodayPage.cooldown.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Add English & Hebrew strings and update `TodayPage.tsx`, `FamilyDashboardPage.tsx`, and `ManageHouseholdPage.tsx`**

- `src/i18n/defaults/en.ts` & `src/i18n/defaults/he.ts`: Add all 8 translation keys listed in **Interfaces** with warm, non-punitive English and RTL-friendly Hebrew copy.
- `src/pages/TodayPage.tsx`:
  - Compute `maxConsecutiveDays = resolveMaxConsecutiveTaskDays(household?.maxConsecutiveTaskDays)` and `lookbackStartDate = getLookbackStartDate(todayDateStr, maxConsecutiveDays)`.
  - Pass `lookbackStartDate` into `subscribeCompletionsForDateRange`.
  - Pass `maxConsecutiveTaskDays: maxConsecutiveDays` into `buildKidDayView`.
  - In `handleComplete`: guard `if (!item.canComplete) return;`, pass `actorRole: profile.role ?? 'kid'`, keep `completedForUid = item.isGeneral ? profile.uid : activeKidUid`, filter `already_completed` lookup by `c.date === todayDateStr && c.taskId === item.task.id`, and handle `result === 'cooldown_locked'` with `setToastMsg(t('today.cooldownToast'))`.
  - In `renderTaskCard`: when `item.isCooldownLocked && !item.canComplete` (kid view), style the card muted, render the `Clock` badge (`today.cooldownKidBadge`) and notice (`today.cooldownKidNotice`), and disable **Mark as done** (`disabled={busyTaskId === item.task.id || !item.canComplete}`). When `item.isCooldownLocked && item.canComplete` (manager preview), render the informational override notice (`today.cooldownManagerNotice`, with `name: targetUser.displayName`, `count: item.priorConsecutiveDays`) while keeping **Mark as done** enabled.
- `src/pages/FamilyDashboardPage.tsx`:
  - Compute `maxConsecutiveDays` and `lookbackStartDate`, widen `subscribeCompletionsForDateRange` to `[lookbackStartDate, todayDateStr]`, and pass `maxConsecutiveTaskDays: maxConsecutiveDays` into `computeFamilyDaySnapshot`.
- `src/pages/ManageHouseholdPage.tsx`:
  - Add `hMaxConsecutiveDays` state synced from `resolveMaxConsecutiveTaskDays(household.maxConsecutiveTaskDays)`.
  - In the Settings form, add the **Max consecutive days for shared tasks** number input (`min={0}`, `max={30}`) with quick preset buttons (`0` No limit, `2`, `3` Default, `5`) and helper text (`manage.maxConsecutiveDaysHelp`).
  - Persist `maxConsecutiveTaskDays: resolveMaxConsecutiveTaskDays(hMaxConsecutiveDays)` in `handleSaveSettings`.

- [ ] **Step 4: Run full verification suite**

Run:
```bash
npm run typecheck
npm test
npm run build
npm run test:rules
```
Expected: All 4 commands succeed with 0 errors and all tests passing.

- [ ] **Step 5: Commit Task 5**

```bash
git add vitest.config.ts src/i18n/defaults/en.ts src/i18n/defaults/he.ts src/pages/TodayPage.tsx src/pages/FamilyDashboardPage.tsx src/pages/ManageHouseholdPage.tsx src/pages/__tests__/TodayPage.cooldown.test.tsx
git commit -m "feat: add cooldown UI, settings controls, and EN/HE translations"
```
