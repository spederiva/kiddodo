# Task Difficulty & Difficulty-Level Cooldown Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace KiddoDo's per-task consecutive-day cooldown with a difficulty-level cooldown (`easy` / `medium` / `hard`) for shared (General) family tasks, complete with neutral 1–3 dot effort indicators, per-tier household settings, bilingual EN/HE resting nudges, and objective difficulty counts in History & Reports.

**Architecture:** Store `difficulty?: TaskDifficulty | null` on shared `TaskTemplate` and `TaskCompletion` (snapshotted on complete/re-complete) and `difficultyCooldownLimits` on `Household`. Compute cross-task difficulty streaks on demand in a pure domain module (`src/domain/difficultyCooldown.ts`) shared by `/today`, `/family`, `/history`, and a pre-transaction indexed query in `completeTaskTransactional` (Approach A), while removing the obsolete per-task 3-day check from `firestore.rules` and validating the new schema fields there.

**Tech Stack:** React 19, TypeScript 5.7, Vite 6, Tailwind CSS 4, Firebase Firestore Web SDK v11, Vitest 3, React Testing Library, `@firebase/rules-unit-testing`.

**Spec:** [2026-12-08-task-difficulty-cooldown-design.md](file:///Users/sebastianp/Developer/kiddodo/docs/plans/2026-12-08-task-difficulty-cooldown-design.md)

## Global Constraints

- **Shared tasks only:** Difficulty tags, effort indicators, cooldowns, and difficulty reports apply strictly to shared General tasks (`category.assignedKidId === null`). Personal (1-kid) tasks never store or display difficulty (`null`/omitted) and are never placed on cooldown.
- **Calm, zero gamification:** No points, weights, scores, badges, or composite indices anywhere. Effort indicators use 3 neutral slate dots (`1`, `2`, or `3` filled) harmonizing across all 8 `CATEGORY_COLORS` themes.
- **Exact defaults & bounds:** `DEFAULT_TASK_DIFFICULTY = 'medium'`; `DEFAULT_DIFFICULTY_COOLDOWN_LIMITS = { easy: 2, medium: 3, hard: 0 }`; per-tier bounds `0..30` integers (`0` = unlimited); Settings presets `0`, `1`, `2`, `3`, `5`.
- **Backward compatibility:** Missing `household.difficultyCooldownLimits` → `{ easy: 2, medium: 3, hard: 0 }`; missing `task.difficulty` on a General task → `'medium'`; missing `completion.difficulty` → template's difficulty, then `'medium'`.
- **Bilingual EN LTR / HE RTL:** Every user-facing label, badge, resting notice, toast, and `aria-label` must exist in both `src/i18n/defaults/en.ts` and `src/i18n/defaults/he.ts`.
- **Phase 1 rules scope:** No cross-task cooldown enforcement in `firestore.rules` and no Cloud Functions; legacy per-task `notOnConsecutiveCooldown` MUST be removed from `firestore.rules` so Hard (`0`) and higher limits are not blocked on Day 4.
- **Verification gates:** `npm run typecheck`, `npm test`, `npm run build`, and `npm run test:rules` must all pass. Never deploy to the cloud without asking.

## Review Focus

1. **Template difficulty edited after prior completions exist:** Completing a task while it was `easy` on Days 1–2 and then editing the template to `hard` on Day 3 must keep Days 1–2 counted toward the `easy` streak and `easy` report totals (via `completion.difficulty` snapshot), not `hard`. *(Pinned in Tasks 1, 2, 3)*
2. **Legacy completion missing `difficulty` with edited, soft-deleted, or purged template:** A pre-feature completion with `difficulty === undefined` resolves to its template's difficulty if present (including soft-deleted templates) and falls back cleanly to `'medium'` if the template was purged or untagged. *(Pinned in Tasks 1, 3)*
3. **Category switched between Personal and General in `/manage` task modal:** Switching from Personal → General reveals the required difficulty segmented control unselected and prevents saving until chosen; switching General → Personal hides it and saves `difficulty: null`. *(Pinned in Task 6)*
4. **Undo then re-complete after template difficulty edit:** Re-completing an undone completion doc (`tx.update`) must overwrite `difficulty` with the template's current difficulty rather than preserving the pre-undo snapshot. *(Pinned in Task 3)*
5. **Singular `1 day in a row` and partial higher-tier availability on `/today`:** When limit is `1` and only one higher tier (e.g., Medium only, or Hard only when Medium rests) has an uncompleted unlocked task today, `/today` must render singular `"1 day in a row"` and name only the available higher tier(s). *(Pinned in Tasks 2, 5)*

---

## File Structure Overview

- **Create:**
  - `src/domain/difficultyCooldown.ts` — Pure difficulty resolution, cooldown limits normalization, lookback calculation, cross-task consecutive-day streak counter, and higher-tier helper.
  - `src/domain/__tests__/difficultyCooldown.test.ts` — Unit tests for `difficultyCooldown.ts`.
  - `src/components/DifficultyIndicator.tsx` — Reusable 3-dot neutral slate effort indicator with optional label and accessible `aria-label`.
  - `src/components/__tests__/DifficultyIndicator.test.tsx` — Component tests for `DifficultyIndicator`.
  - `src/pages/__tests__/HistoryReportsPage.difficulty.test.tsx` — UI tests for Day-by-Day indicators and Reports difficulty breakdown.
- **Modify:**
  - `src/types/models.ts` — Add `TaskDifficulty`, `DifficultyCooldownLimits`, `Household.difficultyCooldownLimits`, `TaskTemplate.difficulty`, `TaskCompletion.difficulty`.
  - `src/domain/taskVisibility.ts` & `src/domain/__tests__/taskVisibility.test.ts` — Switch to difficulty cooldowns, expose `difficulty` and `availableHigherDifficulties` on `VisibleTaskItem`.
  - `src/domain/analytics.ts` & `src/domain/__tests__/analytics.test.ts` — Switch `computeFamilyDaySnapshot` to difficulty cooldowns + `SnapshotTaskEntry.difficulty`; add `generalCompletedByDifficulty` to `computeKidStats`.
  - `src/services/householdService.ts` — Persist normalized `difficultyCooldownLimits` in `createHousehold` and `updateHouseholdSettings`.
  - `src/services/taskService.ts` & `src/services/__tests__/taskService.test.ts` — Persist `difficulty` on tasks, snapshot `difficulty` on completions, enforce Approach A pre-transaction difficulty cooldown check.
  - `src/i18n/defaults/en.ts` & `src/i18n/defaults/he.ts` — Bilingual difficulty labels, resting nudges (singular/plural), settings labels, and report headings.
  - `src/pages/TodayPage.tsx` & `src/pages/__tests__/TodayPage.cooldown.test.tsx` — Effort indicators, smart resting messages, difficulty lookback subscription.
  - `src/pages/FamilyDashboardPage.tsx` — Effort indicators on Shared Family Pool and difficulty lookback subscription.
  - `src/pages/ManageHouseholdPage.tsx` & `src/pages/__tests__/ManageHouseholdPage.cooldown.test.tsx` — Required General-only difficulty segmented control in Task modal, indicator in Tasks list, 3-tier Settings cooldown card.
  - `src/pages/HistoryReportsPage.tsx` — Day-by-Day shared task indicators and Reports "Shared tasks by difficulty" card section.
  - `firestore.rules` & `tests/rules/firestore.rules.test.ts` — Remove legacy per-task `notOnConsecutiveCooldown`; validate `difficultyCooldownLimits` and `difficulty` fields.
  - `scripts/seed-emulator.mjs` — Seed `difficultyCooldownLimits` and General task difficulties.
- **Delete (Task 7, after all callers migrate):**
  - `src/domain/consecutiveLimit.ts`
  - `src/domain/__tests__/consecutiveLimit.test.ts`

---

### Task 1: Data Models & Difficulty Cooldown Domain Engine

**Files:**
- Modify: `src/types/models.ts:34-86`
- Create: `src/domain/difficultyCooldown.ts`
- Test: `src/domain/__tests__/difficultyCooldown.test.ts`

**Interfaces:**
- Consumes: `shiftDate` from `src/domain/dateUtils.ts`
- Produces:
  - In `src/types/models.ts`:
    - `export type TaskDifficulty = 'easy' | 'medium' | 'hard';`
    - `export interface DifficultyCooldownLimits { easy: number; medium: number; hard: number; }`
    - `Household.difficultyCooldownLimits?: DifficultyCooldownLimits;`
    - `TaskTemplate.difficulty?: TaskDifficulty | null;`
    - `TaskCompletion.difficulty?: TaskDifficulty | null;`
  - In `src/domain/difficultyCooldown.ts`:
    - `export const DEFAULT_TASK_DIFFICULTY: TaskDifficulty = 'medium';`
    - `export const DEFAULT_DIFFICULTY_COOLDOWN_LIMITS: DifficultyCooldownLimits = { easy: 2, medium: 3, hard: 0 };`
    - `export const DIFFICULTY_COOLDOWN_UPPER_BOUND = 30;`
    - `export const TASK_DIFFICULTIES: readonly TaskDifficulty[] = ['easy', 'medium', 'hard'];`
    - `export function resolveTaskDifficulty(value?: TaskDifficulty | null): TaskDifficulty`
    - `export function resolveCompletionDifficulty(completion: Pick<TaskCompletion, 'taskId' | 'difficulty'>, tasksById?: ReadonlyMap<string, Pick<TaskTemplate, 'difficulty'>>): TaskDifficulty`
    - `export function resolveDifficultyCooldownLimits(limits?: Partial<DifficultyCooldownLimits> | null): DifficultyCooldownLimits`
    - `export function getMaxCooldownLookbackDays(limits?: Partial<DifficultyCooldownLimits> | null): number`
    - `export function getLookbackStartDate(dateStr: string, limits?: Partial<DifficultyCooldownLimits> | null): string`
    - `export function getHigherDifficulties(difficulty: TaskDifficulty): TaskDifficulty[]`
    - `export function countPriorConsecutiveDifficultyDays(input: { difficulty: TaskDifficulty; kidUid: string; dateStr: string; completions: TaskCompletion[]; tasksById?: ReadonlyMap<string, Pick<TaskTemplate, 'difficulty'>>; maxDaysToCheck: number }): number`
    - `export function isDifficultyOnCooldown(input: { difficulty: TaskDifficulty; isGeneral: boolean; kidUid: string; dateStr: string; completions: TaskCompletion[]; tasksById?: ReadonlyMap<string, Pick<TaskTemplate, 'difficulty'>>; difficultyCooldownLimits?: Partial<DifficultyCooldownLimits> | null }): { isLocked: boolean; priorConsecutiveDays: number; limit: number }`

- [ ] **Step 1: Add difficulty types and optional fields to `src/types/models.ts`**

Add `TaskDifficulty`, `DifficultyCooldownLimits`, `Household.difficultyCooldownLimits?: DifficultyCooldownLimits` (mark `maxConsecutiveTaskDays` `@deprecated`), `TaskTemplate.difficulty?: TaskDifficulty | null`, and `TaskCompletion.difficulty?: TaskDifficulty | null`.

- [ ] **Step 2: Write failing unit tests in `src/domain/__tests__/difficultyCooldown.test.ts`**

Write tests covering:
```ts
describe('resolveTaskDifficulty & resolveCompletionDifficulty', () => {
  it('defaults missing/null task difficulty to medium and preserves valid tiers', () => {
    expect(resolveTaskDifficulty(undefined)).toBe('medium');
    expect(resolveTaskDifficulty(null)).toBe('medium');
    expect(resolveTaskDifficulty('easy')).toBe('easy');
    expect(resolveTaskDifficulty('hard')).toBe('hard');
  });

  it('prefers snapshotted completion.difficulty over mutated template difficulty (Review Focus #1)', () => {
    const tasksById = new Map([['t1', { difficulty: 'hard' as const }]]);
    expect(resolveCompletionDifficulty({ taskId: 't1', difficulty: 'easy' }, tasksById)).toBe('easy');
  });

  it('falls back to template difficulty when completion.difficulty is missing, and to medium if template is purged/untagged (Review Focus #2)', () => {
    const tasksById = new Map([
      ['t_easy', { difficulty: 'easy' as const }],
      ['t_untagged', { difficulty: undefined }],
    ]);
    expect(resolveCompletionDifficulty({ taskId: 't_easy' }, tasksById)).toBe('easy');
    expect(resolveCompletionDifficulty({ taskId: 't_untagged' }, tasksById)).toBe('medium');
    expect(resolveCompletionDifficulty({ taskId: 't_purged' }, tasksById)).toBe('medium');
  });
});

describe('resolveDifficultyCooldownLimits & lookback helpers', () => {
  it('defaults to { easy: 2, medium: 3, hard: 0 } and clamps each tier independently to 0..30', () => {
    expect(resolveDifficultyCooldownLimits(undefined)).toEqual({ easy: 2, medium: 3, hard: 0 });
    expect(resolveDifficultyCooldownLimits({ easy: -2, medium: 45.9, hard: Number.NaN })).toEqual({
      easy: 0,
      medium: 30,
      hard: 0,
    });
    expect(getMaxCooldownLookbackDays({ easy: 2, medium: 5, hard: 0 })).toBe(5);
    expect(getLookbackStartDate('2026-03-02', { easy: 2, medium: 3, hard: 0 })).toBe('2026-02-27');
    expect(getLookbackStartDate('2026-03-02', { easy: 0, medium: 0, hard: 0 })).toBe('2026-03-02');
  });
});

describe('isDifficultyOnCooldown', () => {
  it('closes the Easy Chore Loophole: rotating across different Easy tasks on Day 1 and Day 2 locks all Easy tasks on Day 3 while Medium/Hard stay open', () => {
    // Mon: t_dog (easy), Tue: t_plants (easy) -> Wed: easy locked (priorConsecutiveDays: 2, limit: 2), medium & hard unlocked
  });

  it('counts multiple same-day completions of the same difficulty as 1 calendar day', () => {
    // Tue: t_dog (easy) + t_plants (easy) -> Wed: priorConsecutiveDays === 1, isLocked === false (limit 2)
  });

  it('resets streak on Day 4 after resting Day 3, on sibling completion, or on undone completion', () => {
    // Verify gap, sibling, and status === 'undone' all break streak -> isLocked: false
  });

  it('never locks when limit is 0 (default Hard) or when task is personal (isGeneral: false)', () => {
    // 5 consecutive days of hard with default limits -> isLocked: false, limit: 0
    // personal completions (assignedKidId: 'k1') never contribute to General streak and isGeneral: false returns isLocked: false
  });

  it('uses snapshotted completion.difficulty so editing a template from easy to hard does not break or shift prior easy streak (Review Focus #1)', () => {
    // Mon & Tue completions snapshotted as 'easy', template t1 now 'hard' -> Wed 'easy' is locked, 'hard' is unlocked
  });

  it('returns ordered higher difficulties via getHigherDifficulties', () => {
    expect(getHigherDifficulties('easy')).toEqual(['medium', 'hard']);
    expect(getHigherDifficulties('medium')).toEqual(['hard']);
    expect(getHigherDifficulties('hard')).toEqual([]);
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run src/domain/__tests__/difficultyCooldown.test.ts`
Expected: FAIL (module `../difficultyCooldown` not found).

- [ ] **Step 4: Implement `src/domain/difficultyCooldown.ts`**

Implement all exported constants and pure functions listed in the Interfaces block. In `countPriorConsecutiveDifficultyDays`, filter completions by `c.status === 'completed' && c.completedByUid === kidUid && c.assignedKidId === null && resolveCompletionDifficulty(c, tasksById) === difficulty`, collect into a `Set<string>` of `c.date`, and count backwards from `shiftDate(dateStr, -1)` through `shiftDate(dateStr, -maxDaysToCheck)`, breaking at the first missing date.

- [ ] **Step 5: Run tests and typecheck**

Run: `npx vitest run src/domain/__tests__/difficultyCooldown.test.ts && npm run typecheck`
Expected: All tests PASS, typecheck exits 0.

- [ ] **Step 6: Commit**

```bash
git add src/types/models.ts src/domain/difficultyCooldown.ts src/domain/__tests__/difficultyCooldown.test.ts
git commit -m "feat(domain): add task difficulty models and difficulty cooldown engine"
```

---

### Task 2: Task Visibility & Analytics (Higher-Tier Nudges, Celebration & Difficulty Breakdown)

**Files:**
- Modify: `src/domain/taskVisibility.ts:1-171`
- Modify: `src/domain/analytics.ts:1-235`
- Modify: `src/domain/__tests__/taskVisibility.test.ts`
- Modify: `src/domain/__tests__/analytics.test.ts`

**Interfaces:**
- Consumes: `TaskDifficulty`, `DifficultyCooldownLimits`, `resolveTaskDifficulty`, `resolveCompletionDifficulty`, `isDifficultyOnCooldown`, `getHigherDifficulties` from `src/domain/difficultyCooldown.ts`
- Produces:
  - In `src/domain/taskVisibility.ts`:
    - `VisibleTaskItem` gains `difficulty: TaskDifficulty | null` and `availableHigherDifficulties: TaskDifficulty[]`.
    - `BuildKidDayViewInput` gains `difficultyCooldownLimits?: Partial<DifficultyCooldownLimits>` (keep optional deprecated `maxConsecutiveTaskDays?: number` temporarily until Task 7 cleanup so existing page callers keep compiling).
  - In `src/domain/analytics.ts`:
    - `KidStatsResult` gains `generalCompletedByDifficulty: { easy: number; medium: number; hard: number }`.
    - `SnapshotTaskEntry` gains `difficulty: TaskDifficulty | null`.
    - `computeFamilyDaySnapshot` accepts `difficultyCooldownLimits?: Partial<DifficultyCooldownLimits>` (keep optional deprecated `maxConsecutiveTaskDays?: number` temporarily until Task 7 cleanup).

- [ ] **Step 1: Write failing tests in `src/domain/__tests__/taskVisibility.test.ts` and `src/domain/__tests__/analytics.test.ts`**

Add/update tests covering:
- `taskVisibility.test.ts`:
  - Kid rotating across 2 different Easy General tasks on Days 1–2 locks *all* Easy General tasks on Day 3 (`isCooldownLocked: true`, `canComplete: false`, `difficulty: 'easy'`), while Medium and Hard General tasks remain unlocked (`isCooldownLocked: false`, `canComplete: true`).
  - `availableHigherDifficulties` on locked Easy task returns:
    - `['medium', 'hard']` when both an uncompleted unlocked Medium and Hard task exist today;
    - `['medium']` when only Medium is uncompleted & unlocked today (Review Focus #5);
    - `[]` when no higher-tier uncompleted unlocked General task exists today.
  - `availableHigherDifficulties` on locked Medium task returns `['hard']` when an uncompleted unlocked Hard task exists, and `[]` when none does (Review Focus #5).
  - Personal tasks have `difficulty: null`, `isCooldownLocked: false`, `availableHigherDifficulties: []`.
  - Celebration unlocks when all personal tasks are done and all remaining uncompleted General tasks are cooldown-locked; stays `false` when an unlocked Medium/Hard General task remains.
  - Home Manager previewing locked kid sees `isCooldownLocked: true` and `canComplete: true`.
- `analytics.test.ts`:
  - `computeFamilyDaySnapshot` unlocks per-kid `celebrationUnlocked` when all remaining General tasks are on difficulty cooldown, keeps locked when an unlocked Medium/Hard task remains, and attaches `difficulty` (`easy`/`medium`/`hard`) to General `SnapshotTaskEntry` (using `completion.difficulty` snapshot when completed, else `resolveTaskDifficulty(task.difficulty)`) and `null` to personal entries.
  - `computeKidStats` returns `generalCompletedByDifficulty: { easy, medium, hard }` matching `generalCompletedCount`, respecting `completion.difficulty` snapshot even if template difficulty was later changed (Review Focus #1), and falling back to `'medium'` for legacy untagged completions/tasks.

- [ ] **Step 2: Run domain tests to verify the new assertions fail**

Run: `npx vitest run src/domain/__tests__/taskVisibility.test.ts src/domain/__tests__/analytics.test.ts`
Expected: FAIL on missing `difficulty`, `availableHigherDifficulties`, `generalCompletedByDifficulty`, and difficulty-level lock behavior.

- [ ] **Step 3: Update `src/domain/taskVisibility.ts` and `src/domain/analytics.ts`**

- In `src/domain/taskVisibility.ts`:
  - Build `tasksById = new Map(tasks.map((t) => [t.id, t]))`.
  - For each scheduled task: set `difficulty = isGeneral ? resolveTaskDifficulty(task.difficulty) : null` (for completed General tasks, use `completion ? resolveCompletionDifficulty(completion, tasksById) : resolveTaskDifficulty(task.difficulty)`).
  - Evaluate uncompleted General tasks using `isDifficultyOnCooldown({ difficulty, isGeneral: true, kidUid, dateStr, completions, tasksById, difficultyCooldownLimits })`.
  - After building `activeGeneral`, collect `unlockedDifficulties = new Set(activeGeneral.filter((i) => !i.isCooldownLocked && i.difficulty).map((i) => i.difficulty!))`.
  - Populate `availableHigherDifficulties` on each locked `activeGeneral` item as `getHigherDifficulties(item.difficulty!).filter((d) => unlockedDifficulties.has(d))` (and `[]` otherwise).
- In `src/domain/analytics.ts`:
  - In `computeKidStats`: build `tasksById`, initialize `generalCompletedByDifficulty = { easy: 0, medium: 0, hard: 0 }`, and increment `generalCompletedByDifficulty[resolveCompletionDifficulty(comp, tasksById)]` whenever `dayGeneralCompleted++` runs.
  - In `computeFamilyDaySnapshot`: build `tasksById`, attach `difficulty` to `generalTasks` (`comp?.status === 'completed' ? resolveCompletionDifficulty(comp, tasksById) : resolveTaskDifficulty(task.difficulty)`) and `null` to `personalTasks`, and populate `lockedGeneralTaskIds` via `isDifficultyOnCooldown`.

- [ ] **Step 4: Run tests and typecheck**

Run: `npx vitest run src/domain/__tests__ && npm run typecheck`
Expected: All domain tests PASS, typecheck exits 0.

- [ ] **Step 5: Commit**

```bash
git add src/domain/taskVisibility.ts src/domain/analytics.ts src/domain/__tests__/taskVisibility.test.ts src/domain/__tests__/analytics.test.ts
git commit -m "feat(domain): switch visibility and analytics to difficulty-level cooldowns and breakdown"
```

---

### Task 3: Firestore Services (`householdService` & `taskService`) with Approach A Enforcement

**Files:**
- Modify: `src/services/householdService.ts:14-95`
- Modify: `src/services/taskService.ts:1-25,158-216,286-384`
- Modify: `src/services/__tests__/taskService.test.ts`

**Interfaces:**
- Consumes: `TaskDifficulty`, `DifficultyCooldownLimits`, `resolveTaskDifficulty`, `resolveDifficultyCooldownLimits`, `isDifficultyOnCooldown` from `src/domain/difficultyCooldown.ts`
- Produces:
  - `createHousehold(input: { ...; difficultyCooldownLimits?: Partial<DifficultyCooldownLimits>; ... })`
  - `updateHouseholdSettings(householdId, patch: Partial<Pick<Household, 'name' | 'defaultLang' | 'workweekDays' | 'timezone' | 'difficultyCooldownLimits'>>, actor)`
  - `createTask(householdId, input: { ...; difficulty?: TaskDifficulty | null; ... }, actor)`
  - `updateTask(householdId, taskId, patch: Partial<Pick<TaskTemplate, 'title' | 'description' | 'categoryId' | 'difficulty' | 'recurrence' | 'activeFrom' | 'sortOrder'>>, actor)`
  - `completeTaskTransactional(input: { householdId: string; task: TaskTemplate; category: Category; date: string; actor: { uid: string; displayName: string }; completedForUid?: string; actorRole?: UserRole; tasksById?: ReadonlyMap<string, Pick<TaskTemplate, 'difficulty'>> }): Promise<'completed' | 'already_completed' | 'cooldown_locked'>`

- [ ] **Step 1: Update `src/services/__tests__/taskService.test.ts` with failing tests for Approach A difficulty cooldown and snapshotting**

Update the Firestore mock in `taskService.test.ts` to support `getDoc` (reads `store.get(ref.path)`) and `getDocs` (filters `store` entries under the collection path matching `where('date', '>=', start)` and `where('date', '<=', end)`). Add tests covering:
- Cross-task Easy rotation (`t_easy1` on Day 1, `t_easy2` on Day 2) blocks kid completing `t_easy3` on Day 3 (`'cooldown_locked'`, no `txSetSpy`/`txUpdateSpy`/`logAuditSpy`) when household omits `difficultyCooldownLimits` (default Easy = 2).
- Medium task remains allowed on Day 3 even when Easy is locked, and `tx.set` writes `difficulty: 'medium'`.
- Hard task with default limit `0` is allowed even after 5 consecutive Hard days, and writes `difficulty: 'hard'`.
- Snapshotted `completion.difficulty: 'easy'` still locks `'easy'` on Day 3 even if the prior task's template was later changed to `'hard'` (Review Focus #1).
- Legacy completion missing `difficulty` resolves via `tasksById` or `getDoc(taskTemplates/{id})` (and defaults to `'medium'` if missing) so legacy Medium tasks lock on Day 4 (Review Focus #2).
- Re-completing an undone completion doc calls `tx.update` with the task's current `difficulty` (overwriting any pre-undo snapshot, Review Focus #4).
- Personal task writes `difficulty: null` and is never blocked by cooldown.
- Home Manager override succeeds even when kid has hit the difficulty limit.

- [ ] **Step 2: Run service tests to verify they fail**

Run: `npx vitest run src/services/__tests__/taskService.test.ts`
Expected: FAIL on missing `getDoc`/`getDocs` cross-task check and missing `difficulty` snapshot writes.

- [ ] **Step 3: Implement updates in `src/services/householdService.ts` and `src/services/taskService.ts`**

- In `src/services/householdService.ts`:
  - Replace `maxConsecutiveTaskDays` handling in `createHousehold` and `updateHouseholdSettings` with `difficultyCooldownLimits` normalized via `resolveDifficultyCooldownLimits` (keep temporary optional `maxConsecutiveTaskDays` in `updateHouseholdSettings` patch type only if needed before Task 6; better: remove from `householdService.ts` only once `ManageHouseholdPage` updates in Task 6, or accept both in `updateHouseholdSettings` until Task 7 cleanup so `tsc` stays green now).
- In `src/services/taskService.ts`:
  - Import `getDoc`, `getDocs` from `firebase/firestore`.
  - Update `createTask` and `updateTask` to accept and persist `difficulty?: TaskDifficulty | null` (write `difficulty: input.difficulty ?? null` in `createTask`).
  - In `completeTaskTransactional`:
    - Before `runTransaction`, if `actorRole === 'kid' && category.assignedKidId === null`:
      1. `const hhSnap = await getDoc(doc(db, 'households', householdId));`
      2. `const limits = resolveDifficultyCooldownLimits(hhSnap.exists() ? hhSnap.data().difficultyCooldownLimits : undefined);`
      3. `const taskDifficulty = resolveTaskDifficulty(task.difficulty);`
      4. `const limit = limits[taskDifficulty];`
      5. If `limit > 0`: query `households/${householdId}/taskCompletions` where `date >= shiftDate(date, -limit)` and `date <= shiftDate(date, -1)` via `getDocs`.
      6. Build a merged `Map<string, Pick<TaskTemplate, 'difficulty'>>` starting from `input.tasksById` (plus `[task.id, task]`). For any returned completion with `status === 'completed' && completedByUid === targetUid && assignedKidId === null && !c.difficulty` whose `taskId` is not in the map, fetch `getDoc(doc(db, 'households', householdId, 'taskTemplates', c.taskId))` once per unique `taskId` and store its `{ difficulty }`.
      7. Call `isDifficultyOnCooldown({ difficulty: taskDifficulty, isGeneral: true, kidUid: targetUid, dateStr: date, completions: priorCompletions, tasksById: resolvedTasksById, difficultyCooldownLimits: limits })`. If `isLocked`, return `'cooldown_locked'`.
    - Inside `runTransaction`:
      - Compute `const snapshotDifficulty = category.assignedKidId === null ? resolveTaskDifficulty(task.difficulty) : null;`
      - Include `difficulty: snapshotDifficulty` in both `payload` (`tx.set`) and `tx.update`.

- [ ] **Step 4: Run tests and typecheck**

Run: `npx vitest run src/services/__tests__/taskService.test.ts && npm run typecheck`
Expected: PASS, typecheck exits 0.

- [ ] **Step 5: Commit**

```bash
git add src/services/householdService.ts src/services/taskService.ts src/services/__tests__/taskService.test.ts
git commit -m "feat(services): snapshot task difficulty and enforce difficulty cooldown pre-transaction"
```

---

### Task 4: Bilingual Localization (EN + HE) & Reusable `DifficultyIndicator` Component

**Files:**
- Modify: `src/i18n/defaults/en.ts`
- Modify: `src/i18n/defaults/he.ts`
- Create: `src/components/DifficultyIndicator.tsx`
- Create: `src/components/__tests__/DifficultyIndicator.test.tsx`

**Interfaces:**
- Consumes: `TaskDifficulty` from `src/types/models.ts`, `useI18n` from `src/i18n/I18nContext.tsx`
- Produces:
  - `export function DifficultyIndicator(props: { difficulty: TaskDifficulty; showLabel?: boolean; className?: string }): JSX.Element`
  - New i18n keys in both `en.ts` and `he.ts` (note: updating existing `today.cooldown*` keys happens in Task 5 alongside `TodayPage.tsx` so `npm test` stays green after Task 4):
    - `difficulty.easy`, `difficulty.medium`, `difficulty.hard`
    - `difficulty.ariaLabel` (`Effort: {level}` / `רמת מאמץ: {level}`)
    - `today.daysInARowSingle` (`1 day in a row` / `יום אחד ברציפות`), `today.daysInARowPlural` (`{count} days in a row` / `{count} ימים ברציפות`)
    - `today.cooldownKidTryBoth` (`You've done {difficulty} family tasks {days} — try a {first} or {second} one today!` / `ביצעת משימות משפחתיות ברמה {difficulty} במשך {days} — נסה/י משימה ברמה {first} או {second} היום!`)
    - `today.cooldownKidTryOne` (`You've done {difficulty} family tasks {days} — try a {target} one today!` / `ביצעת משימות משפחתיות ברמה {difficulty} במשך {days} — נסה/י משימה ברמה {target} היום!`)
    - `today.cooldownKidResting` (`You've done {difficulty} family tasks {days} — resting today!` / `ביצעת משימות משפחתיות ברמת {difficulty} במשך {days} — נחות היום!`)
    - `history.sharedByDifficulty` (`Shared tasks by difficulty` / `משימות משפחתיות לפי רמת מאמץ`)
    - `manage.taskDifficulty` (`Difficulty` / `רמת מאמץ`)
    - `manage.taskDifficultyRequired` (`Choose Easy, Medium, or Hard for shared family tasks.` / `יש לבחור קלה, בינונית או מאתגרת עבור משימה משפחתית.`)
    - `manage.difficultyCooldownTitle` (`Shared task difficulty cooldowns` / `הפסקות לפי רמת מאמץ למשימות משפחתיות`)
    - `manage.difficultyCooldownHelp` (`Limits how many consecutive calendar days a kid can do shared tasks of the same difficulty. Set to 0 for no limit. Personal tasks are not affected.` / `מגביל כמה ימים קלנדריים ברציפות ילד/ה יכול/ה לבצע משימות משפחתיות מאותה רמת מאמץ. הגדרת 0 מבטלת את המגבלה. משימות אישיות אינן מושפעות.`)
    - `manage.cooldownUnlimitedChip` (`0 (Unlimited)` / `0 (ללא הגבלה)`)

- [ ] **Step 1: Add all English and Hebrew translation keys to `src/i18n/defaults/en.ts` and `src/i18n/defaults/he.ts`**

Add the keys listed above in both files, using `Easy` / `Medium` / `Hard` in English and `קלה` / `בינונית` / `מאתגרת` in Hebrew. Ensure every key in `EN_DEFAULTS` also exists in `HE_DEFAULTS`.

- [ ] **Step 2: Write failing tests in `src/components/__tests__/DifficultyIndicator.test.tsx`**

```ts
// @vitest-environment jsdom
describe('DifficultyIndicator', () => {
  it('renders 1, 2, or 3 filled dots out of 3 with localized aria-label for easy, medium, and hard', () => {
    // Assert role="img" has aria-label "Effort: Easy" / "Effort: Medium" / "Effort: Hard"
    // Assert filled dot count (data-filled="true") is 1 for easy, 2 for medium, 3 for hard, and total dots is always 3
  });

  it('renders visible label text only when showLabel is true', () => {
    // Default showLabel=false -> no visible "Easy" text node; showLabel=true -> renders "Easy"
  });
});
```

- [ ] **Step 3: Run component test to verify it fails**

Run: `npx vitest run src/components/__tests__/DifficultyIndicator.test.tsx`
Expected: FAIL (module `../DifficultyIndicator` not found).

- [ ] **Step 4: Implement `src/components/DifficultyIndicator.tsx`**

Render an `inline-flex items-center gap-1.5` container with `role="img"` and `aria-label={t('difficulty.ariaLabel', { level: t(\`difficulty.${difficulty}\`) })}`. Inside, render 3 small circular dots (`w-2 h-2 rounded-full`) with `data-filled={index < filledCount ? 'true' : 'false'}` using neutral slate fills (`bg-[#475569]` filled vs `bg-[#CBD5E1]` unfilled), and optional `<span>{t(\`difficulty.${difficulty}\`)}</span>` when `showLabel` is true.

- [ ] **Step 5: Run tests and typecheck**

Run: `npx vitest run src/components/__tests__/DifficultyIndicator.test.tsx && npm run typecheck`
Expected: PASS, typecheck exits 0.

- [ ] **Step 6: Commit**

```bash
git add src/i18n/defaults/en.ts src/i18n/defaults/he.ts src/components/DifficultyIndicator.tsx src/components/__tests__/DifficultyIndicator.test.tsx
git commit -m "feat(ui): add bilingual difficulty strings and neutral DifficultyIndicator component"
```

---

### Task 5: `/today` & `/family` UI (Effort Indicators, Smart Resting Notices & Lookback)

**Files:**
- Modify: `src/i18n/defaults/en.ts:78-82`, `src/i18n/defaults/he.ts:78-82`
- Modify: `src/pages/TodayPage.tsx:19-255,368-430`
- Modify: `src/pages/FamilyDashboardPage.tsx:6-55,170-214`
- Modify: `src/pages/__tests__/TodayPage.cooldown.test.tsx`

**Interfaces:**
- Consumes: `getLookbackStartDate`, `resolveDifficultyCooldownLimits` from `src/domain/difficultyCooldown.ts`; `VisibleTaskItem.difficulty`, `VisibleTaskItem.availableHigherDifficulties` from `src/domain/taskVisibility.ts`; `SnapshotTaskEntry.difficulty` from `src/domain/analytics.ts`; `DifficultyIndicator` from `src/components/DifficultyIndicator.tsx`
- Produces: Updated `/today` and `/family` pages wired completely to `household.difficultyCooldownLimits`.

- [ ] **Step 1: Update `src/pages/__tests__/TodayPage.cooldown.test.tsx` with failing tests for difficulty cooldown UX**

Update test fixtures to include:
- Personal task (`t_personal`), Easy General tasks (`t_easy1`, `t_easy2`), Medium General task (`t_med`), Hard General task (`t_hard`).
- Test: subscribes with `getLookbackStartDate(TODAY, difficultyCooldownLimits)` (e.g., max of `{ easy: 2, medium: 3, hard: 0 }` = 3 days → `'2026-12-01'`).
- Test: renders `<DifficultyIndicator />` (`Effort: Easy` / `Effort: Medium` / `Effort: Hard`) on shared tasks and **not** on personal tasks.
- Test: when kid completed `t_easy1` on Day 1 and `t_easy2` on Day 2, Easy tasks are muted & disabled on Day 3 with `"You've done Easy family tasks 2 days in a row — try a Medium or Hard one today!"`, comments remain enabled, and Medium/Hard stay interactive.
- Test: when limit is `1` and only Medium (not Hard) is scheduled/open today, resting notice uses singular `"1 day in a row"` and `"try a Medium one today!"` (Review Focus #5).
- Test: when no higher-difficulty unlocked task exists today, resting notice shows `"You've done Easy family tasks 2 days in a row — resting today!"`.
- Test: when Home Manager previews a locked kid, notice shows `"Resting for Daniel (Easy family tasks done 2 days in a row) — managers can override."`, Mark as done stays enabled, and clicking it calls `completeTaskTransactional` with `completedForUid: 'p1'` and `actorRole: 'home_manager'`.
- Test: `already_completed` toast matches today only and `cooldown_locked` shows the resting toast.

- [ ] **Step 2: Run TodayPage tests to verify they fail**

Run: `npx vitest run src/pages/__tests__/TodayPage.cooldown.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Update `today.cooldown*` keys in `en.ts`/`he.ts`, `src/pages/TodayPage.tsx`, and `src/pages/FamilyDashboardPage.tsx`**

- In `src/i18n/defaults/en.ts` and `src/i18n/defaults/he.ts`: update `today.cooldownKidBadge` (`Resting today · {days}` / `במנוחה היום · {days}`), `today.cooldownManagerNotice` (`Resting for {name} ({difficulty} family tasks done {days}) — managers can override.` / `במנוחה עבור {name} (משימות משפחתיות ברמת {difficulty} בוצעו {days}) — מנהלים יכולים לעקוף.`), and `today.cooldownToast` (`Shared tasks of this difficulty are resting today — try another level or check back tomorrow!` / `משימות משפחתיות ברמה זו במנוחה היום — אפשר לבחור ברמה אחרת או לחזור מחר!`).
- In `src/pages/TodayPage.tsx`:
  - Replace `maxConsecutiveDays` with `difficultyCooldownLimits = useMemo(() => resolveDifficultyCooldownLimits(household?.difficultyCooldownLimits), [household?.difficultyCooldownLimits])` and `lookbackStartDate = useMemo(() => getLookbackStartDate(todayDateStr, difficultyCooldownLimits), [todayDateStr, difficultyCooldownLimits])`.
  - Pass `difficultyCooldownLimits` into `buildKidDayView`.
  - Build `tasksById = useMemo(() => new Map(tasks.map((tk) => [tk.id, tk])), [tasks])` and pass `tasksById` into `completeTaskTransactional`.
  - In `renderTaskCard`:
    - When `item.isGeneral && item.difficulty`, render `<DifficultyIndicator difficulty={item.difficulty} />` in the badge row.
    - Format `daysText = item.priorConsecutiveDays === 1 ? t('today.daysInARowSingle') : t('today.daysInARowPlural', { count: item.priorConsecutiveDays })`.
    - Render kid resting notice based on `item.availableHigherDifficulties`:
      - length === 2 → `t('today.cooldownKidTryBoth', { difficulty, days: daysText, first, second })`
      - length === 1 → `t('today.cooldownKidTryOne', { difficulty, days: daysText, target })`
      - length === 0 → `t('today.cooldownKidResting', { difficulty, days: daysText })`
    - Render manager override notice with `t('today.cooldownManagerNotice', { name: targetUser.displayName, difficulty, days: daysText })`.
  - In the Completed Today list: render `<DifficultyIndicator difficulty={item.difficulty} />` when `item.isGeneral && item.difficulty`.
- In `src/pages/FamilyDashboardPage.tsx`:
  - Replace `maxConsecutiveDays` with `difficultyCooldownLimits` and `getLookbackStartDate(todayDateStr, difficultyCooldownLimits)`.
  - Pass `difficultyCooldownLimits` into `computeFamilyDaySnapshot`.
  - In the Shared Family Pool grid: render `<DifficultyIndicator difficulty={entry.difficulty} />` when `entry.difficulty` is non-null.

- [ ] **Step 4: Run tests and typecheck**

Run: `npx vitest run src/pages/__tests__/TodayPage.cooldown.test.tsx && npm run typecheck`
Expected: PASS, typecheck exits 0.

- [ ] **Step 5: Commit**

```bash
git add src/i18n/defaults/en.ts src/i18n/defaults/he.ts src/pages/TodayPage.tsx src/pages/FamilyDashboardPage.tsx src/pages/__tests__/TodayPage.cooldown.test.tsx
git commit -m "feat(pages): wire difficulty indicators and smart resting notices on Today and Family"
```

---

### Task 6: `/manage` & `/history` UI (Task Difficulty Picker, Settings Cooldowns & Difficulty Reports)

**Files:**
- Modify: `src/pages/ManageHouseholdPage.tsx:17-22,76-125,156-220,278-315,378-430,720-780,908-1017`
- Modify: `src/pages/HistoryReportsPage.tsx:275-340,359-432`
- Modify: `src/pages/__tests__/ManageHouseholdPage.cooldown.test.tsx`
- Create: `src/pages/__tests__/HistoryReportsPage.difficulty.test.tsx`

**Interfaces:**
- Consumes: `TASK_DIFFICULTIES`, `DEFAULT_DIFFICULTY_COOLDOWN_LIMITS`, `DIFFICULTY_COOLDOWN_UPPER_BOUND`, `resolveTaskDifficulty`, `resolveDifficultyCooldownLimits` from `src/domain/difficultyCooldown.ts`; `DifficultyIndicator` from `src/components/DifficultyIndicator.tsx`; `KidStatsResult.generalCompletedByDifficulty` and `SnapshotTaskEntry.difficulty` from `src/domain/analytics.ts`
- Produces: Complete `/manage` (Tasks + Settings) and `/history` (Day-by-Day + Reports) UI.

- [ ] **Step 1: Update `src/pages/__tests__/ManageHouseholdPage.cooldown.test.tsx` and create `src/pages/__tests__/HistoryReportsPage.difficulty.test.tsx` with failing tests**

- In `ManageHouseholdPage.cooldown.test.tsx`:
  - **Settings tab:** renders Easy, Medium, and Hard cooldown controls with defaults (`2`, `3`, `0`) when `difficultyCooldownLimits` is absent; clicking quick-select chips (`0`, `1`, `2`, `3`, `5`) updates the tier input; typing a custom number (`7`) and saving calls `updateHouseholdSettings` with `{ difficultyCooldownLimits: { easy: 7, medium: 3, hard: 0 } }`; clearing an input and blurring reverts to the saved value instead of snapping to `0`.
  - **Tasks tab & modal:**
    - Tasks list displays `<DifficultyIndicator showLabel />` on General tasks and omits it on Personal tasks.
    - Opening "New task" with a General category shows the 3-way `Easy / Medium / Hard` segmented control unselected; submitting without picking a difficulty blocks `createTask` and displays the validation message; selecting `Hard` and submitting calls `createTask` with `difficulty: 'hard'`.
    - Switching category in the modal from General → Personal hides the difficulty control and saves `difficulty: null`; switching from Personal → General reveals it unselected and requires selection (Review Focus #3).
    - Editing a legacy untagged General task pre-selects `Medium`.
- In `HistoryReportsPage.difficulty.test.tsx`:
  - **Day-by-Day tab:** renders `<DifficultyIndicator />` next to General tasks in the Shared Family Pool (using historical completion snapshot difficulty when completed) and does not render it on personal tasks.
  - **Reports tab:** renders the **"Shared tasks by difficulty"** section inside each kid's report card with accurate individual Easy, Medium, and Hard counts (no points or scores).

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/pages/__tests__/ManageHouseholdPage.cooldown.test.tsx src/pages/__tests__/HistoryReportsPage.difficulty.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Update `src/pages/ManageHouseholdPage.tsx` and `src/pages/HistoryReportsPage.tsx`**

- In `src/pages/ManageHouseholdPage.tsx`:
  - Add task modal state: `taskDifficulty: TaskDifficulty | null` and `taskDifficultyError: boolean`.
  - Derive `selectedTaskCategory = activeCategories.find((c) => c.id === taskCategoryId)` and `isSelectedCategoryGeneral = selectedTaskCategory?.assignedKidId === null`.
  - `openNewTask`: set `taskDifficulty(null)`, `taskDifficultyError(false)`.
  - `openEditTask`: if task's category is General, set `taskDifficulty(resolveTaskDifficulty(task.difficulty))`; else `null`. Clear error.
  - On category `<select>` change: if switching from Personal → General, reset `taskDifficulty(null)` and clear error; if switching to Personal, set `taskDifficulty(null)` and clear error.
  - In `handleSaveTask`: if `isSelectedCategoryGeneral && !taskDifficulty`, set `taskDifficultyError(true)` and return. Otherwise pass `difficulty: isSelectedCategoryGeneral ? taskDifficulty : null` to `createTask` / `updateTask`.
  - In Tasks tab list: when `cat?.assignedKidId === null`, render `<DifficultyIndicator difficulty={resolveTaskDifficulty(task.difficulty)} showLabel />`.
  - In Task modal JSX: when `isSelectedCategoryGeneral`, render a 3-way segmented control (`role="radiogroup"`) for `easy`, `medium`, `hard` showing `<DifficultyIndicator difficulty={tier} showLabel />` inside each button, plus inline error message when `taskDifficultyError` is true.
  - In Settings tab: replace `hMaxConsecutiveDays` state with `hCooldownInputs: Record<TaskDifficulty, string>` initialized from `resolveDifficultyCooldownLimits(household.difficultyCooldownLimits)`. Render a dedicated **Shared task difficulty cooldowns** card with 3 rows (`easy`, `medium`, `hard`), each having `<DifficultyIndicator difficulty={tier} showLabel />`, preset chips `[0, 1, 2, 3, 5]` (labeling `0` with `t('manage.cooldownUnlimitedChip')`), and a labeled numeric `<input type="number" min={0} max={30}>` that reverts empty/NaN input on blur to that tier's saved value. Save `{ difficultyCooldownLimits }` via `updateHouseholdSettings`.
- In `src/pages/HistoryReportsPage.tsx`:
  - Day-by-Day tab (General Pool section): when `entry.difficulty`, render `<DifficultyIndicator difficulty={entry.difficulty} />` beside `entry.task.title`.
  - Reports tab (inside each kid's card, below the 2 summary tiles): render a calm neutral box (`bg-[#F7FAFA] border border-[#DCE7E7] rounded-[12px] p-3`) titled `t('history.sharedByDifficulty')` with a 3-column grid showing `<DifficultyIndicator difficulty={tier} showLabel />` and `stats.generalCompletedByDifficulty[tier]` for `easy`, `medium`, `hard`.

- [ ] **Step 4: Run tests and typecheck**

Run: `npx vitest run src/pages/__tests__/ManageHouseholdPage.cooldown.test.tsx src/pages/__tests__/HistoryReportsPage.difficulty.test.tsx && npm run typecheck`
Expected: PASS, typecheck exits 0.

- [ ] **Step 5: Commit**

```bash
git add src/pages/ManageHouseholdPage.tsx src/pages/HistoryReportsPage.tsx src/pages/__tests__/ManageHouseholdPage.cooldown.test.tsx src/pages/__tests__/HistoryReportsPage.difficulty.test.tsx
git commit -m "feat(pages): add task difficulty picker, per-tier cooldown settings, and difficulty reports"
```

---

### Task 7: Firestore Security Rules, Seed Script & Legacy Cleanup

**Files:**
- Modify: `firestore.rules:87-150,290-350`
- Modify: `tests/rules/firestore.rules.test.ts:493-890`
- Modify: `scripts/seed-emulator.mjs:110-122,225-355`
- Modify: `src/domain/taskVisibility.ts`, `src/domain/analytics.ts`, `src/services/householdService.ts` (remove any temporary deprecated `maxConsecutiveTaskDays` parameters)
- Delete: `src/domain/consecutiveLimit.ts`, `src/domain/__tests__/consecutiveLimit.test.ts`

**Interfaces:**
- Consumes: `DifficultyCooldownLimits` and `TaskDifficulty` schema from Task 1.
- Produces: Validated Firestore security rules without legacy per-task cooldown lockouts, updated emulator seed data, and zero dead per-task cooldown code.

- [ ] **Step 1: Update `tests/rules/firestore.rules.test.ts` for the new schema and removed per-task rule**

Replace the old `maxConsecutiveTaskDays` / per-task 3-day lockout tests with tests asserting:
- `households/{hid}` `update` (and `create`) validates `difficultyCooldownLimits`:
  - Accepts `{ easy: 2, medium: 3, hard: 0 }`, `{ easy: 0, medium: 0, hard: 0 }`, `{ easy: 30, medium: 15, hard: 1 }`.
  - Rejects negative values (`easy: -1`), `> 30` (`medium: 31`), floats (`hard: 1.5`), strings (`easy: '2'`), missing keys (`{ easy: 2, medium: 3 }`), and extra keys (`{ easy: 2, medium: 3, hard: 0, extreme: 1 }`).
  - Still succeeds when updating other household fields on a legacy doc that contains `maxConsecutiveTaskDays` and omits `difficultyCooldownLimits`.
- `taskTemplates/{taskId}` `create` and `update` accept `difficulty: 'easy' | 'medium' | 'hard' | null` (and omitted) and reject invalid values (`'extreme'`, `1`).
- `taskCompletions/{completionId}` `create` and `update` accept `difficulty: 'easy' | 'medium' | 'hard' | null` (and omitted) and reject invalid values (`'extreme'`, `2`).
- Kid completing the same General task on Day 4 (after 3 consecutive prior days) **succeeds** in rules (confirming the legacy per-task `notOnConsecutiveCooldown` rule is removed so Hard = 0 / higher limits are not blocked).
- Existing kid rules (today-only window, own `completedByUid` / `markedByUid`, own undo, `completionId == date + '_' + taskId`) continue to pass.

- [ ] **Step 2: Update `firestore.rules`**

- Remove legacy helpers: `todayWindowBaseTs`, `priorDateStr`, `completedByMeOn`, `householdCooldownLimit`, `isGeneralCategory`, `isGeneralTask`, `isLockedByConsecutiveDays`, `notOnConsecutiveCooldown`.
- Add helper `validDifficultyTierLimit(val)`: `val is int && val >= 0 && val <= 30`.
- Add helper `validDifficultyCooldownLimits(data)`:
  ```
  return !('difficultyCooldownLimits' in data)
    || (
      data.difficultyCooldownLimits is map
      && data.difficultyCooldownLimits.keys().hasOnly(['easy', 'medium', 'hard'])
      && data.difficultyCooldownLimits.keys().hasAll(['easy', 'medium', 'hard'])
      && validDifficultyTierLimit(data.difficultyCooldownLimits.easy)
      && validDifficultyTierLimit(data.difficultyCooldownLimits.medium)
      && validDifficultyTierLimit(data.difficultyCooldownLimits.hard)
    );
  ```
- Add helper `validOptionalDifficulty(data)`:
  ```
  return !('difficulty' in data)
    || data.difficulty == null
    || data.difficulty in ['easy', 'medium', 'hard'];
  ```
- Wire `validDifficultyCooldownLimits(request.resource.data)` onto `/households/{hid}` `create` and `update` (alongside `validConsecutiveDaysSetting` for untouched legacy fields).
- Wire `validOptionalDifficulty(request.resource.data)` onto `/taskTemplates/{taskId}` `create`/`update` and `/taskCompletions/{completionId}` `create`/`update`.
- Remove `&& notOnConsecutiveCooldown(...)` from `/taskCompletions/{completionId}` `create` and `update`.

- [ ] **Step 3: Update `scripts/seed-emulator.mjs` and delete dead `consecutiveLimit` files**

- In `scripts/seed-emulator.mjs`:
  - Replace `maxConsecutiveTaskDays: 3` with `difficultyCooldownLimits: { easy: 2, medium: 3, hard: 0 }`.
  - Add `difficulty: 'hard'` to `task-dishwasher`, `difficulty: 'easy'` to `task-dog`, `difficulty: 'medium'` to `task-trash`, and `difficulty: 'easy'` on the seeded `task-dog` completions.
- Delete `src/domain/consecutiveLimit.ts` and `src/domain/__tests__/consecutiveLimit.test.ts`, and remove any temporary deprecated `maxConsecutiveTaskDays` params left in `taskVisibility.ts`, `analytics.ts`, and `householdService.ts`.

- [ ] **Step 4: Run full verification suite**

Run:
```bash
npm run typecheck
npm test
npm run build
npm run test:rules
```
Expected: All 4 commands exit 0 with zero failures.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat(rules): validate difficulty schema, remove legacy per-task rule, and clean up"
```
