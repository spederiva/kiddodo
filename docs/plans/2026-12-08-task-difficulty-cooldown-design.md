# Task Difficulty & Difficulty-Level Cooldown — Design

**Date:** 2026-12-08
**Status:** Approved
**Product Spec:** [KiddoDo — Task Difficulty - Difficulty-Level Cooldown.md](file:///Users/sebastianp/Developer/kiddodo/docs/KiddoDo%20—%20Task%20Difficulty%20-%20Difficulty-Level%20Cooldown.md)
**Implementation Plan:** [2026-12-08-task-difficulty-cooldown-plan.md](file:///Users/sebastianp/Developer/kiddodo/docs/plans/2026-12-08-task-difficulty-cooldown-plan.md)

---

## 1. Intent & Why

KiddoDo currently limits how many consecutive calendar days a child can claim the *exact same* shared family (General) task. In households with several easy shared chores (e.g., "Feed the dog", "Water the plants", "Wipe the table"), a child can rotate between different easy chores day after day and avoid medium or hard shared chores indefinitely — the **"Easy Chore Loophole."**

This feature replaces the per-task cooldown with a **difficulty-level cooldown** across all shared (General) tasks:
1. Every shared (General) task has a difficulty tier (**Easy**, **Medium**, or **Hard**), shown as a subtle 1-, 2-, or 3-dot neutral effort indicator.
2. Home Managers configure independent consecutive-day limits per difficulty tier (defaults: **Easy = 2**, **Medium = 3**, **Hard = 0 / unlimited**), superseding the single `maxConsecutiveTaskDays` setting.
3. Completing any shared task of difficulty `L` on consecutive calendar days counts toward a single streak for difficulty `L`. Once a child hits the limit, *all* uncompleted shared tasks of difficulty `L` rest for that child today, gently encouraging them toward available higher-difficulty shared tasks while keeping the experience calm, non-gamified, and bilingual (EN LTR / HE RTL).
4. History & Reports surfaces an objective count of Easy, Medium, and Hard shared tasks completed per child.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- Close the "Easy Chore Loophole" by tracking consecutive calendar days by difficulty tier across all shared (General) tasks.
- Require Easy, Medium, or Hard difficulty on every new shared (General) task; fall back gracefully to Medium for existing untagged shared tasks.
- Let Home Managers configure per-tier limits (`0–30`, `0` = no limit) with quick-select presets (`0`, `1`, `2`, `3`, `5`).
- Display a subtle, non-gamified 1–3 dot neutral effort indicator on shared tasks across `/today`, `/family`, `/history`, and `/manage`.
- Explain resting tasks clearly to kids with warm, non-punitive English and Hebrew messages, including higher-tier nudges when available and Home Manager override support.
- Preserve accurate daily celebration unlocking when all remaining uncompleted shared tasks are resting.
- Show objective Easy / Medium / Hard shared-task counts per child in History & Reports (no points, scores, or weights).

### Non-Goals
- Applying difficulty tags, visual effort indicators, or cooldowns to **personal (1-kid)** tasks (`category.assignedKidId !== null`). Personal tasks never store or display difficulty and are never placed on cooldown.
- Adding points, difficulty weights, scores, badges, or any gamification.
- Implementing cross-task difficulty cooldown enforcement in Firebase Security Rules or standing up Firebase Cloud Functions during Phase 1.
- Tracking consecutive scheduled occurrences for non-daily tasks (streaks evaluate sequential calendar days only).

### Anti-Goals
- **Never block completion celebrations:** A child who completes all personal tasks must unlock *"All done for today! Great job!"* when every remaining uncompleted shared task is resting for them.
- **Never leave children confused:** Resting messages must explain *why* a task is resting (the difficulty tier and consecutive day count) even if the child performed a *different* task of that difficulty yesterday.
- **Never break backward compatibility:** Existing households without `difficultyCooldownLimits`, existing tasks without `difficulty`, and existing completions without `difficulty` must work with zero crashes or manual migration.
- **Never let legacy Firestore rules silently block new settings:** Removing the old per-task `notOnConsecutiveCooldown` check from `firestore.rules` is mandatory so Hard (unlimited) or higher-limit tiers are not erroneously blocked on Day 4.
- **Never display stale states:** Streaks compute on demand from `taskCompletions`; any retroactive edit or undo by a Home Manager in History immediately updates today's availability.

---

## 3. Constraints

- **Stack:** Firebase Hosting + Firestore Web SDK SPA (no Cloud Functions). Firestore client transactions (`runTransaction`) only support single-document `tx.get(ref)` calls, not collection queries.
- **Timezones:** Dates are household-local `YYYY-MM-DD` strings (`Household.timezone`), shifted via `shiftDate` (`src/domain/dateUtils.ts`).
- **Localization:** Full English (LTR, `src/i18n/defaults/en.ts`) and Hebrew (RTL, `src/i18n/defaults/he.ts`) coverage across all UI, aria-labels, badges, settings, and resting notices.
- **Existing visual system:** Neutral slate effort indicators must harmonize across all 8 `CATEGORY_COLORS` themes without introducing bright or game-like accents.
- **Verification:** `npm run typecheck`, `npm test`, `npm run build`, and `npm run test:rules` (Firestore emulator) must all pass.

---

## 4. Approaches Considered

| Approach | How it works | Trade-offs | Verdict |
| :--- | :--- | :--- | :--- |
| **Approach A: Pure domain streak engine + fresh pre-transaction query in `completeTaskTransactional`** | Keep `taskCompletions` as single source of truth with `difficulty` snapshotted on complete. Widen `/today` and `/family` subscriptions to `max(easy, medium, hard)` days. In `completeTaskTransactional`, when a kid completes a General task, run one indexed date-range query (`[D - limit, D - 1]`) before `runTransaction` to check the difficulty streak against fresh Firestore data, then run `runTransaction` to prevent double-claims and write the `difficulty` snapshot. Remove old per-task `notOnConsecutiveCooldown` from `firestore.rules` and validate new fields. | Adds 1 small indexed query per kid General-task tap and leaves a tiny TOCTOU window between query and commit, but keeps service enforcement self-contained, accurate against stale tabs or rapid manager edits, and supports all `0–30` limits with zero new collections. | **Chosen** |
| **Approach B: Pure domain streak engine + validate against already-subscribed completions** | Same schema, domain logic, and `firestore.rules` cleanup as Approach A, but `TodayPage` passes its live `onSnapshot` completions into `completeTaskTransactional` instead of re-querying Firestore on tap. | Zero extra reads on tap and simpler service code, but relies on caller subscription freshness rather than checking fresh server state right before write. | Not chosen |
| **Approach C: Denormalized daily-difficulty summary docs** | Maintain a marker/counter doc per `(kidUid, date, difficulty)` inside transactions so transactions and `firestore.rules` could check `D-1..D-N` via `tx.get` / `get()`. | Fragile on undo when multiple tasks of the same difficulty were completed on the same day, requires backfilling legacy completions, and conflicts with Phase 1's on-demand streak design. | Dropped |

**Why Approach A:** It honors Phase 1's on-demand client-side enforcement scope without extra collections or Cloud Functions, keeps `completeTaskTransactional` self-contained and resilient to concurrent edits, and cleanly supports any per-tier limit from `0` to `30`.

---

## 5. Decided Behavior & System Design

### 5.1 Data Model & Backward Compatibility (`src/types/models.ts`)
- Add types:
  - `export type TaskDifficulty = 'easy' | 'medium' | 'hard';`
  - `export interface DifficultyCooldownLimits { easy: number; medium: number; hard: number; }`
- **`Household`:**
  - Add `difficultyCooldownLimits?: DifficultyCooldownLimits;`
  - Keep `maxConsecutiveTaskDays?: number;` as a deprecated optional field on the interface for backward-compatible reads; all new logic reads `difficultyCooldownLimits` and ignores `maxConsecutiveTaskDays`.
  - *(Our call, confirmed with user)* Any household document lacking `difficultyCooldownLimits` falls back directly to `{ easy: 2, medium: 3, hard: 0 }`.
- **`TaskTemplate`:**
  - Add `difficulty?: TaskDifficulty | null;`
  - Stored on shared (General) tasks only. Personal tasks store `null` (or omit the field).
  - Existing General task templates without `difficulty` default gracefully to `'medium'` via `resolveTaskDifficulty`.
- **`TaskCompletion`:**
  - Add `difficulty?: TaskDifficulty | null;`
  - When a General task is completed (or re-completed after an undo), snapshot the task's current resolved difficulty (`resolveTaskDifficulty(task.difficulty)`) onto the completion document. For personal tasks, write `null`.
  - Subsequent edits to a task template's difficulty do not mutate historical streaks or historical reports.
  - Historical fallback for older completions lacking `difficulty`: resolve from `tasksById.get(completion.taskId)?.difficulty`, falling back to `'medium'`.

### 5.2 Domain Logic (`src/domain/difficultyCooldown.ts`, superseding `src/domain/consecutiveLimit.ts`)
- Defaults & constants:
  - `DEFAULT_TASK_DIFFICULTY: TaskDifficulty = 'medium'`
  - `DEFAULT_DIFFICULTY_COOLDOWN_LIMITS: DifficultyCooldownLimits = { easy: 2, medium: 3, hard: 0 }`
  - `DIFFICULTY_COOLDOWN_UPPER_BOUND = 30`
- Pure helpers:
  - `resolveTaskDifficulty(value?: TaskDifficulty | null): TaskDifficulty` — returns `'easy' | 'medium' | 'hard'` if valid, else `'medium'`.
  - `resolveCompletionDifficulty(completion: TaskCompletion, tasksById?: ReadonlyMap<string, TaskTemplate>): TaskDifficulty` — prefers valid `completion.difficulty`, else falls back to `resolveTaskDifficulty(tasksById?.get(completion.taskId)?.difficulty)`.
  - `resolveDifficultyCooldownLimits(limits?: Partial<DifficultyCooldownLimits> | null): DifficultyCooldownLimits` — resolves each tier independently (floor + clamp to `[0, 30]`; `undefined`/`null`/`NaN` falls back to that tier's default).
  - `getMaxCooldownLookbackDays(limits?: Partial<DifficultyCooldownLimits> | null): number` — `Math.max(resolved.easy, resolved.medium, resolved.hard)`.
  - `getLookbackStartDate(dateStr: string, limits?: Partial<DifficultyCooldownLimits> | null): string` — returns `maxDays > 0 ? shiftDate(dateStr, -maxDays) : dateStr`.
  - `countPriorConsecutiveDifficultyDays({ difficulty, kidUid, dateStr, completions, tasksById, maxDaysToCheck }): number`:
    - Collect a `Set<string>` of eligible calendar dates `c.date` where:
      - `c.status === 'completed'`
      - `c.completedByUid === kidUid`
      - `c.assignedKidId === null` (General shared task)
      - `resolveCompletionDifficulty(c, tasksById) === difficulty`
    - Iterate `i = 1..maxDaysToCheck`: if `shiftDate(dateStr, -i)` is in the set, increment `streak`; otherwise `break` at the first gap.
    - Completing multiple shared tasks of difficulty `L` on the same calendar day deduplicates naturally in the date set and counts as `1` calendar day.
  - `isDifficultyOnCooldown({ difficulty, isGeneral, kidUid, dateStr, completions, tasksById, difficultyCooldownLimits }): { isLocked: boolean; priorConsecutiveDays: number; limit: number }`:
    - If `!isGeneral`, return `{ isLocked: false, priorConsecutiveDays: 0, limit: 0 }`.
    - Resolve `limit = resolvedLimits[difficulty]`. If `limit === 0`, return `{ isLocked: false, priorConsecutiveDays: 0, limit: 0 }`.
    - Compute `priorConsecutiveDays = countPriorConsecutiveDifficultyDays(...)` with `maxDaysToCheck: limit`.
    - Return `{ isLocked: priorConsecutiveDays >= limit, priorConsecutiveDays, limit }`.
  - `getHigherDifficulties(difficulty: TaskDifficulty): TaskDifficulty[]`:
    - `'easy' -> ['medium', 'hard']`, `'medium' -> ['hard']`, `'hard' -> []`.

### 5.3 Visibility, Higher-Tier Nudge & Celebration (`src/domain/taskVisibility.ts`, `src/domain/celebration.ts`, `src/domain/analytics.ts`)
- **`buildKidDayView` (`src/domain/taskVisibility.ts`):**
  - Replace `maxConsecutiveTaskDays?: number` with `difficultyCooldownLimits?: Partial<DifficultyCooldownLimits>`.
  - Extend `VisibleTaskItem` with:
    - `difficulty: TaskDifficulty | null` (`resolveTaskDifficulty(task.difficulty)` for General tasks; `null` for personal tasks).
    - `availableHigherDifficulties: TaskDifficulty[]` (for resting General tasks: the ordered subset of `getHigherDifficulties(item.difficulty)` that have at least one uncompleted, non-cooldown-locked General task scheduled today for `kidUid`).
  - Evaluate cooldown per uncompleted General task via `isDifficultyOnCooldown` (caching per-difficulty result across tasks of the same tier is fine as an optimization).
  - Add every uncompleted, cooldown-locked General task ID to `lockedGeneralTaskIds` and pass it into `isCelebrationUnlocked` (unchanged in `src/domain/celebration.ts`):
    - Personal tasks all done + every remaining uncompleted General task resting → celebration **unlocks**.
    - Personal tasks all done + at least one unlocked General task remaining → celebration stays **pending**.
  - Home Manager preview (`viewerRole === 'home_manager'`): `isCooldownLocked` stays `true` (to show the manager notice), while `canComplete` stays `true`.
- **`computeFamilyDaySnapshot` (`src/domain/analytics.ts`):**
  - Replace `maxConsecutiveTaskDays?: number` with `difficultyCooldownLimits?: Partial<DifficultyCooldownLimits>`.
  - Add `difficulty: TaskDifficulty | null` to `SnapshotTaskEntry` (for General tasks: if `comp?.status === 'completed'`, use `resolveCompletionDifficulty(comp, tasksById)`, else `resolveTaskDifficulty(task.difficulty)`; for personal tasks: `null`).
  - Compute per-kid `lockedGeneralTaskIds` using `isDifficultyOnCooldown` so Family Dashboard `celebrationUnlocked` matches `/today`.
- **`computeKidStats` (`src/domain/analytics.ts`):**
  - Extend `KidStatsResult` with `generalCompletedByDifficulty: { easy: number; medium: number; hard: number }`.
  - When counting a kid's completed General task on each date in `dateRange`, resolve `resolveCompletionDifficulty(comp, tasksById)` and increment the corresponding tier count. `easy + medium + hard` always equals `generalCompletedCount`.

### 5.4 Services (`src/services/taskService.ts`, `src/services/householdService.ts`)
- **`householdService.ts`:**
  - `createHousehold` accepts optional `difficultyCooldownLimits?: Partial<DifficultyCooldownLimits>` and stores `difficultyCooldownLimits: resolveDifficultyCooldownLimits(input.difficultyCooldownLimits)`.
  - `updateHouseholdSettings` accepts `difficultyCooldownLimits` in patch and normalizes it with `resolveDifficultyCooldownLimits`.
- **`taskService.ts`:**
  - `createTask` accepts optional `difficulty?: TaskDifficulty | null` (writes the chosen tier for General tasks, `null` for personal tasks).
  - `updateTask` accepts `difficulty` in patch.
  - `completeTaskTransactional` (Approach A):
    - When `actorRole === 'kid'` and `category.assignedKidId === null`:
      1. Read `households/{householdId}` via `getDoc` and resolve `difficultyCooldownLimits`.
      2. Resolve `taskDifficulty = resolveTaskDifficulty(task.difficulty)` and `limit = limits[taskDifficulty]`.
      3. If `limit > 0`, run a Firestore query on `households/{householdId}/taskCompletions` with `where('date', '>=', shiftDate(date, -limit))` and `where('date', '<=', shiftDate(date, -1))` via `getDocs`.
      4. For any returned completion with `status === 'completed'`, `completedByUid === targetUid`, `assignedKidId === null`, and missing `difficulty`, resolve its template difficulty using an optional passed-in `tasksById` map or (if missing from the map) by fetching `taskTemplates/{c.taskId}` via `getDoc`.
      5. Evaluate `isDifficultyOnCooldown(...)`. If locked, return `'cooldown_locked'` immediately without entering `runTransaction`.
    - Inside `runTransaction`:
      - Check `snap.exists() && snap.data().status === 'completed'` → return `'already_completed'`.
      - Compute `snapshotDifficulty = category.assignedKidId === null ? resolveTaskDifficulty(task.difficulty) : null`.
      - Write `difficulty: snapshotDifficulty` on both `tx.set` (new doc) and `tx.update` (re-completion after undo).
    - Home Managers skip the cooldown check and retain current override attribution (`completedByUid = profile.uid` on `/today`, allowing the previewed child's streak to reset tomorrow).

### 5.5 Firestore Security Rules (`firestore.rules`)
- **Remove legacy per-task cooldown enforcement:** Delete `notOnConsecutiveCooldown(...)` from `taskCompletions` `create` and `update` rules (along with its now-unused helper functions) so kids are not blocked by the old 3-day per-task rule when Hard = 0 or a tier limit > 3.
- **Keep all existing kid safeguards:** `isCompletionKid(hid)`, `isTodayWindow(...)`, `completionId == date + '_' + taskId`, `completedByUid == request.auth.uid`, `markedByUid == request.auth.uid`, and own-undo checks remain unchanged.
- **Add schema validation:**
  - On `/households/{hid}` `create` and `update`: if `'difficultyCooldownLimits' in request.resource.data`, require it to be a map with exact keys `['easy', 'medium', 'hard']`, each an `int` in `[0, 30]`. Keep backward-compatible allowance if legacy `maxConsecutiveTaskDays` exists on an untouched field.
  - On `/households/{hid}/taskTemplates/{taskId}` `create` and `update`: if `'difficulty' in request.resource.data`, require `difficulty == null || difficulty in ['easy', 'medium', 'hard']`.
  - On `/households/{hid}/taskCompletions/{completionId}` `create` and `update`: if `'difficulty' in request.resource.data`, require `difficulty == null || difficulty in ['easy', 'medium', 'hard']`.

### 5.6 UI, UX & Localization (EN LTR / HE RTL)
- **Visual Effort Indicator (`src/components/DifficultyIndicator.tsx`):** *(Our call, confirmed with user)*
  - Three subtle dots in neutral slate: 1 filled for Easy (`●○○`), 2 filled for Medium (`●●○`), 3 filled for Hard (`●●●`), optionally accompanied by the localized tier name (`showLabel` for `/manage` and `/history` Reports).
  - Accessible `aria-label` (e.g., `Effort: Easy` / `רמת מאמץ: קלה`).
  - Displayed on shared (General) tasks only across `/today` (active & completed), `/family` (Shared Family Pool), `/history` (Day-by-Day), and `/manage` (Tasks list & modal).
- **`/today` (`src/pages/TodayPage.tsx`):**
  - Subscribe completions from `getLookbackStartDate(todayDateStr, difficultyCooldownLimits)` through `todayDateStr`.
  - Resting shared task cards stay muted (`opacity-80`, neutral surface/border), disable the primary **Mark as done** button for kids, keep comments open, and show:
    - **Kid view, higher-difficulty unlocked shared task(s) available today:** *(Our call, confirmed with user — dynamic tier naming)*
      - Both Medium & Hard available (Easy resting):
        - EN: `"You've done Easy family tasks {count} days in a row — try a Medium or Hard one today!"` (with singular `1 day in a row`)
        - HE: `"ביצעת משימות משפחתיות ברמה קלה במשך {count} ימים ברציפות — נסה/י משימה ברמה בינונית או מאתגרת היום!"` (with singular `יום אחד`)
      - Single higher tier available (e.g., Easy resting & only Medium open, or Medium resting & Hard open):
        - EN: `"You've done {difficulty} family tasks {count} days in a row — try a {target} one today!"`
        - HE: `"ביצעת משימות משפחתיות ברמת {difficulty} במשך {count} ימים ברציפות — נסה/י משימה ברמה {target} היום!"`
    - **Kid view, no higher-difficulty unlocked shared task available:**
      - EN: `"You've done {difficulty} family tasks {count} days in a row — resting today!"`
      - HE: `"ביצעת משימות משפחתיות ברמת {difficulty} במשך {count} ימים ברציפות — נחות היום!"`
    - **Manager previewing a kid:**
      - EN: `"Resting for {name} ({difficulty} family tasks done {count} days in a row) — managers can override."`
      - HE: `"במנוחה עבור {name} (משימות משפחתיות ברמת {difficulty} בוצעו {count} ימים ברציפות) — מנהלים יכולים לעקוף."`
- **`/family` (`src/pages/FamilyDashboardPage.tsx`):**
  - Subscribe completions using `getLookbackStartDate(todayDateStr, difficultyCooldownLimits)` and pass `difficultyCooldownLimits` into `computeFamilyDaySnapshot`.
  - Render `<DifficultyIndicator />` on each card in the Shared Family Pool.
- **`/history` (`src/pages/HistoryReportsPage.tsx`):**
  - **Day-by-Day tab:** Render `<DifficultyIndicator />` next to each item in the Shared Family Pool (using `entry.difficulty`, reflecting historical completion snapshots).
  - **Weekly & Monthly Reports tab:** Add an objective **"Shared tasks by difficulty"** breakdown inside each child's card showing individual counts for Easy, Medium, and Hard alongside their dot indicators (no points, scores, or weights).
- **`/manage` (`src/pages/ManageHouseholdPage.tsx`):**
  - **Tasks tab:** Show `<DifficultyIndicator showLabel />` on General task cards (nothing on personal tasks).
  - **Create / Edit Task modal:** *(Our call, confirmed with user)*
    - Show a 3-way segmented control (`Easy · Medium · Hard` with dots) **only** when the selected category is General (`assignedKidId === null`).
    - When creating a new General task (or moving a previously personal task into a General category), start with no tier pre-selected and require an explicit choice before saving.
    - When editing an existing General task, pre-select `resolveTaskDifficulty(task.difficulty)` (so legacy untagged General tasks pre-fill Medium).
    - When saving a personal task, store `difficulty: null`.
  - **Settings tab:**
    - Replace the single `maxConsecutiveTaskDays` input with a **Shared Task Difficulty Cooldowns** card containing independent rows for Easy (1 dot), Medium (2 dots), and Hard (3 dots).
    - Each row provides quick-select preset chips (`0`, `1`, `2`, `3`, `5`) and a numeric input (`0–30`), reverting empty/invalid input on blur to that tier's saved value.
- **Seed Script (`scripts/seed-emulator.mjs`):**
  - Update `demo-family` to set `difficultyCooldownLimits: { easy: 2, medium: 3, hard: 0 }` and assign `easy`, `medium`, and `hard` difficulties to the seeded General tasks.

---

## 6. Verification Expectations

- **Domain unit tests (`vitest`):**
  - `difficultyCooldown.test.ts`: defaults (`{ easy: 2, medium: 3, hard: 0 }`), clamping (`0–30`), legacy `undefined`/`null` task and completion fallback to `'medium'`, cross-task Easy rotation locks all Easy tasks on Day 3 while Medium/Hard stay open, multiple same-day completions of same difficulty count as 1 calendar day, skipping a day / sibling completion / manager undo resets streak, limit `0` allows unlimited consecutive days, personal tasks never lock, historical completion snapshot insulates streak from later template difficulty edits, month/year boundary lookback dates.
  - `taskVisibility.test.ts`: kid locked on Easy while Medium/Hard remain open, `availableHigherDifficulties` accurately reflects which higher tiers are uncompleted & unlocked today (both, single, or none), sibling unlocked, manager previewing locked kid keeps `canComplete: true`, celebration unlocks when personal tasks are done and all remaining shared tasks are resting (and stays locked when an unlocked Medium/Hard task remains).
  - `analytics.test.ts`: `computeFamilyDaySnapshot` respects `difficultyCooldownLimits` for per-kid `celebrationUnlocked` and attaches snapshotted `difficulty` to General entries; `computeKidStats` returns accurate `generalCompletedByDifficulty` counts honoring completion snapshots and legacy `'medium'` fallback.
- **Service tests (`src/services/__tests__/taskService.test.ts`):**
  - `completeTaskTransactional` writes `difficulty` snapshot on create and re-completion after undo (and `null` on personal tasks), blocks kid on cross-task difficulty cooldown (`'cooldown_locked'`) including legacy completions lacking `difficulty`, allows `limit = 0`, allows sibling and Home Manager override.
- **UI component/page tests:**
  - `TodayPage.cooldown.test.tsx`: renders effort dots on shared tasks only, shows higher-tier nudge vs resting-today notice vs manager override notice, disables Mark as done for locked kids while keeping comments clickable, shows cooldown toast on `'cooldown_locked'`.
  - `ManageHouseholdPage.cooldown.test.tsx`: Task modal shows/requires difficulty segmented control for General categories and hides it for personal categories; Settings tab renders independent Easy/Medium/Hard controls with presets `0, 1, 2, 3, 5` and persists `difficultyCooldownLimits`.
  - `HistoryReportsPage` tests (or analytics + UI test): Day-by-Day shows difficulty indicator on shared tasks; Reports displays objective Easy/Medium/Hard counts per child.
- **Firestore Rules emulator tests (`tests/rules/firestore.rules.test.ts`):**
  - Household `difficultyCooldownLimits` accepts valid maps with ints `0..30` and rejects negative, `> 30`, float, string, missing keys, or extra keys.
  - `taskTemplates` and `taskCompletions` accept `null` or `'easy' | 'medium' | 'hard'` for `difficulty` and reject invalid values.
  - Kid is no longer blocked by the removed per-task 3-day rule (e.g., repeating a Hard task on Day 4 succeeds in rules), while existing kid rules (today-only window, own-completion, own-undo, no spoofing another user) remain enforced.
- **Build & checks:** `npm run typecheck`, `npm test`, `npm run build`, and `npm run test:rules`.

---

## 7. Left to the Builder

- Exact Tailwind spacing, dot diameters, segmented-control styling, and card layout polish within KiddoDo's existing visual tokens (`kd-card`, `#0C3B56`, `#4E626E`, `#DCE7E7`, neutral slate).
- Exact Hebrew grammar tweaks for singular/plural (`יום אחד` / `{count} ימים`) and gender-neutral phrasing (`נסה/י`) consistent with `src/i18n/defaults/he.ts`.
- Whether to remove `src/domain/consecutiveLimit.ts` outright or re-export any helpers during transition (final code should have no dead per-task cooldown code).
- Internal helper decomposition and test fixture structure across test suites.
