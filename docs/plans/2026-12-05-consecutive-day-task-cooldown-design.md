# Consecutive-Day Task Cooldown — Design

**Date:** 2026-12-05
**Status:** Approved
**Implementation Plan:** [2026-12-05-consecutive-day-task-cooldown-plan.md](file:///Users/sebastianp/Developer/kiddodo/docs/plans/2026-12-05-consecutive-day-task-cooldown-plan.md)

---

## 1. Intent & Why

In households with multiple kids, shared family (**General**) chores vary in effort. Without a limit, one kid can repeatedly grab the same "easy" shared chore every day, leaving the harder shared chores to their siblings.

This feature prevents a kid from claiming the same shared family task more than a household-configurable number of **consecutive calendar days** in a row (default: **3 days**). Once a kid hits the limit, that task rests for them on `/today` for a day (while siblings can still claim it and Home Managers can still override it). After one calendar day passes without that kid completing it, their consecutive streak resets to `0` and the task unlocks again the following day.

**Example with default limit `3`:**
- **Days 1, 2, 3:** Daniel completes shared "Feed the dog" each day → allowed.
- **Day 4:** "Feed the dog" is **disabled** for Daniel on `/today` with an explanation badge. Maya can still complete it, and a Home Manager can still override it.
- **Day 5:** Because Daniel did not complete it on Day 4, his consecutive streak resets to `0` → "Feed the dog" is **enabled** for Daniel again.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- Stop any kid from completing the same shared family (General) task more than `N` consecutive calendar days in a row.
- Make `N` configurable per household (default `3`), including the ability to turn the limit off (`0`).
- Communicate the cooldown clearly to kids on `/today` without shame or gamified penalties, matching KiddoDo's calm, objective tone (English + Hebrew RTL).
- Preserve sibling access to the task and Home Manager override capability.
- Enforce the cooldown consistently across UI, client Firestore transactions, and Firestore Security Rules (within Firestore's read budget).
- Keep the **"All done for today!"** celebration accurate on both `/today` and the Family Dashboard when cooldowns are active.

### Non-Goals
- Applying cooldown limits to **personal (1-kid)** tasks (`category.assignedKidId !== null`). Daily personal routines must remain completable every day.
- Counting **consecutive scheduled occurrences** for non-daily tasks (e.g. Mon/Wed/Fri). Explicitly decided: count consecutive **calendar days** only.
- Per-task or per-category cooldown overrides (the limit is household-wide).
- Introducing Cloud Functions or a new Firestore collection / denormalized streak counter.
- Changing how Home Manager attribution works on `/today` for shared tasks.

### Anti-Goals (what would make this a failure even if it technically works)
- **Punishing a kid's celebration:** Blocking a kid from unlocking *"All done for today!"* when they finished all their personal tasks and every *remaining* uncompleted shared task is on cooldown for them.
- **Stale streaks after History edits:** A Home Manager undoing or fixing a past day in **History → Day by day** failing to immediately update whether today's task is locked.
- **Breaking existing households:** Existing Firestore `households/{hid}` documents that lack `maxConsecutiveTaskDays` failing to load, failing rules checks, or defaulting to `0` instead of `3`.
- **Rule spoofing:** Allowing a kid to bypass Firestore rules by submitting a fake `categoryId` or `assignedKidId` in a `taskCompletions` payload.

---

## 3. Constraints

- **Architecture:** KiddoDo is a Firebase Hosting + Firestore SPA (`firebase.json` has Hosting, Auth, and Firestore only — no Cloud Functions).
- **Firestore Security Rules limits:** Rules do not support loops and cap document accesses (`get()` / `exists()`) at **10 per request**.
- **Timezones:** Dates are stored as household-local `YYYY-MM-DD` strings (`Household.timezone`). Firestore rules validate "today" via `isTodayWindow(dateStr)` using `request.time` and `±14h` UTC offsets.
- **Localization:** All user-facing strings must be added to both English (`src/i18n/defaults/en.ts`) and Hebrew (`src/i18n/defaults/he.ts`) and work cleanly in RTL.
- **Existing tests:** `npm run typecheck`, `npm test`, `npm run build`, and `npm run test:rules` (emulator-backed) must all pass.

---

## 4. Approaches Considered

| Approach | How it works | Trade-offs | Verdict |
| :--- | :--- | :--- | :--- |
| **Option 1: Lookback query + transaction check + Firestore Rules (`1–5` days)** | Keep `taskCompletions` as the single source of truth. Widen `/today` and Family Dashboard completion subscriptions to `[today - limit, today]`. Enforce for all limits (`1–30`) in `completeTaskTransactional`, and enforce server-side in `firestore.rules` for `1–5` days. | Zero denormalized state to drift when History is edited; matches existing kid security-rule coverage for typical limits (`1–5`, including default `3`); stays within Firestore's 10-read cap. Limits `6–30` rely on UI + transaction enforcement rather than rules. | **Chosen** |
| **Option 2: Lookback query + transaction check only** | Same read path and transaction check as Option 1, but `firestore.rules` only validates `maxConsecutiveTaskDays` (`0–30`) on household updates without checking prior completions. | Simpler `firestore.rules` with no `1–5` vs `6–30` split and fewer rule reads per completion, but kids aren't blocked server-side if someone bypasses the UI/transaction directly. | Not chosen |
| **Option 3: Denormalized streak counter doc per `(kid, task)`** | Maintain a separate counter document (`streakCount`, `lastCompletedDate`) updated on every write so rules could check any limit (`1–30`) in 1 read. | Fragile whenever Home Managers undo or edit past days in **History → Day by day** (requires rescanning history anyway); adds a new write surface and sync bugs on a no-Functions stack. | Dropped |

**Why Option 1:** It matches how `firestore.rules` already enforces other kid constraints (today-only completions, own-undo), enforces the default `3`-day limit (and `1–5`) server-side without extra collections, and automatically reflects any History edits or undos.

---

## 5. Decided Behavior & System Design

### 5.1 Household Configuration *(User decided: configurable per household, default `3`; Our call: location, `0–30` bounds, `0` = off)*
- Add optional `maxConsecutiveTaskDays?: number` to `Household` (`src/types/models.ts`).
- Resolution helper (`resolveMaxConsecutiveTaskDays`):
  - `undefined`, `null`, or `NaN` → `3` (backward-compatible default for existing households).
  - Otherwise floor and clamp to `[0, 30]`.
  - `0` disables the cooldown limit entirely.
- Persistence (`src/services/householdService.ts`):
  - `createHousehold` accepts optional `maxConsecutiveTaskDays` and saves the resolved value (default `3`).
  - `updateHouseholdSettings` allows updating `maxConsecutiveTaskDays`.
- UI (`src/pages/ManageHouseholdPage.tsx`, **Settings & trash** tab):
  - Number input (`min={0}`, `max={30}`) with quick presets (e.g., `0` No limit, `2`, `3` Default, `5`) and short helper text explaining it applies to shared family tasks only.
- Seed script (`scripts/seed-emulator.mjs`): set `maxConsecutiveTaskDays: 3` on `demo-family`.

### 5.2 Streak & Cooldown Rule *(User decided: General tasks only, consecutive calendar days, Day 1–3 allowed / Day 4 disabled / Day 5 unlocked)*
- Create a pure domain module (`src/domain/consecutiveLimit.ts`) used by visibility, dashboard analytics, and services:
  - Applies **only** to General tasks (`category.assignedKidId === null`). Personal tasks are never locked.
  - When `limit === 0`, no task is locked.
  - Given `(taskId, kidUid, dateStr, completions, limit)`:
    - Count backwards through consecutive calendar days `dateStr - 1`, `dateStr - 2`, …, `dateStr - limit` (using `shiftDate` from `src/domain/dateUtils.ts`).
    - A prior day counts **only if** there is a completion record for `(priorDate, taskId)` with `status === 'completed'` **and** `completedByUid === kidUid`.
    - Stop at the first gap (missing doc, `status === 'undone'`, or completed by someone else).
    - `isLocked = priorConsecutiveDays >= limit`.
  - Provide `getLookbackStartDate(dateStr, limit)` returning `limit > 0 ? shiftDate(dateStr, -limit) : dateStr`.

### 5.3 Visibility & Celebration *(Our call: unlock celebration when all remaining shared tasks are locked; keep locked if another unlocked shared task remains)*
- `src/domain/taskVisibility.ts`:
  - Accept optional `maxConsecutiveTaskDays?: number` in `BuildKidDayViewInput`.
  - Extend `VisibleTaskItem` with:
    - `isCooldownLocked: boolean` — `true` when the task is uncompleted today, is a General task, and `kidUid` has reached the household limit.
    - `priorConsecutiveDays: number` — consecutive prior calendar days completed by `kidUid`.
    - `canComplete: boolean` — `!isCompleted && (!isCooldownLocked || viewerRole === 'home_manager')`.
  - Keep today's completion lookup strictly filtered to `c.date === dateStr` so passing multi-day `completions` has no side effects.
  - Pass the set of locked uncompleted General task IDs (`lockedGeneralTaskIds`) into `isCelebrationUnlocked`.
- `src/domain/celebration.ts`:
  - Accept optional `lockedGeneralTaskIds?: ReadonlySet<string>` in `CelebrationInput`.
  - Uncompleted General tasks in `lockedGeneralTaskIds` do not count as remaining doable General tasks.
  - Result:
    - If a kid finishes all personal tasks and **every** remaining uncompleted shared task is on cooldown for them → celebration **unlocks**.
    - If a kid finishes all personal tasks and **at least one unlocked** shared task still remains → celebration stays **locked** (nudging them to pick another shared task).
- `src/domain/analytics.ts` (`computeFamilyDaySnapshot`):
  - Accept optional `maxConsecutiveTaskDays?: number`.
  - Compute per-kid `lockedGeneralTaskIds` from the lookback completions and pass it to `isCelebrationUnlocked`, keeping `FamilyDashboardPage` consistent with `TodayPage`.

### 5.4 Home Manager Override Attribution *(User decided: keep current `/today` behavior — credit the Home Manager)*
- When a Home Manager previews a kid on `/today` and clicks **Mark as done** on a cooldown-locked shared task:
  - Keep `completedForUid = item.isGeneral ? profile.uid : activeKidUid` in `TodayPage.tsx`.
  - The completion is attributed to the Home Manager (`completedByUid = profile.uid`), clearing the task from today's shared pool.
  - Because the previewed kid is not recorded as `completedByUid` today, that kid's consecutive streak resets to `0` tomorrow.

### 5.5 Read Subscriptions & Transactional Write Enforcement
- **Subscriptions:**
  - `TodayPage.tsx` and `FamilyDashboardPage.tsx` subscribe to `subscribeCompletionsForDateRange(household.id, getLookbackStartDate(todayDateStr, maxConsecutiveDays), todayDateStr, setCompletions)`.
  - In `TodayPage.tsx` `handleComplete`, filter the `already_completed` toast lookup by `c.date === todayDateStr && c.taskId === item.task.id` (since `completions` now spans multiple days).
- **Transaction (`completeTaskTransactional` in `src/services/taskService.ts`):**
  - Accept optional `actorRole?: UserRole` and return `Promise<'completed' | 'already_completed' | 'cooldown_locked'>`.
  - Inside `runTransaction`, when `actorRole === 'kid'` and `category.assignedKidId === null`:
    - Read `households/{householdId}` to resolve `maxConsecutiveTaskDays`.
    - If `limit > 0`, read prior completion docs `${shiftDate(date, -i)}_${task.id}` for `i = 1..limit` inside the transaction.
    - If all `limit` prior days have `status === 'completed'` and `completedByUid === (completedForUid ?? actor.uid)`, abort without writing and return `'cooldown_locked'`.
  - Home Managers (`actorRole === 'home_manager'`) skip the cooldown check.
  - On `'cooldown_locked'`, `TodayPage.tsx` displays a friendly toast notification.

### 5.6 Firestore Security Rules (`firestore.rules`)
- **Household setting validation:** On `/households/{hid}` `create` and `update`, if `maxConsecutiveTaskDays` is present, require `int` in `[0, 30]`.
- **Kid completion cooldown check (`1–5` days):**
  - Applies on `/households/{hid}/taskCompletions/{completionId}` for `isKid(hid)` on both `create` and `undone -> completed` `update`.
  - Home Managers (`isHomeManager(hid)`) remain completely unrestricted.
  - Must verify the task's actual category from Firestore (`taskTemplates/{taskId}` → `categories/{task.categoryId}` has `assignedKidId == null`), rather than trusting `request.resource.data.assignedKidId` or `categoryId` alone, so a kid cannot spoof a personal category to bypass the rule.
  - Resolve `limit` from `households/{hid}.data.maxConsecutiveTaskDays` (default `3` when missing).
  - When `1 <= limit <= 5`, derive the matching `baseTs` from `isTodayWindow(dateStr)` (`request.time`, `request.time - 14h`, or `request.time + 14h`), compute `formatUtcDate(baseTs - duration.value(daysAgo * 24, 'h'))` for `daysAgo = 1..limit`, and deny if all `limit` prior docs exist with `status == 'completed'` and `completedByUid == request.auth.uid`.
  - **Read-budget verification:** `users/{uid}` (1) + `households/{hid}` (1) + `taskTemplates/{taskId}` (1) + `categories/{catId}` (1) + up to 5 prior completion docs (5) = **9 document accesses max** (safely within Firestore's 10-access limit).
  - When `limit == 0` or `limit > 5`, rules allow the write (client transaction & UI enforce `6–30`).

### 5.7 `/today` Card UX & Localization
- **Kid view (locked General task):**
  - Muted card styling with a clock badge explaining the cooldown (e.g., *"Resting today — done {count} days in a row. Available tomorrow!"*).
  - **Mark as done** button disabled (`!item.canComplete`), and `handleComplete` early-returns if `!item.canComplete`.
  - Comments button remains usable.
- **Home Manager previewing a locked kid:**
  - Card remains actionable (`canComplete === true`) with an informational notice (e.g., *"Disabled for {name} (done {count} days in a row) — managers can override"*).
- **Localization:** Add English (`src/i18n/defaults/en.ts`) and Hebrew (`src/i18n/defaults/he.ts`) keys for settings labels/presets, kid cooldown badge/notice, manager override notice, and cooldown toast.

---

## 6. Verification Expectations

- **Unit tests (`vitest`):**
  - `consecutiveLimit.test.ts`: default fallback (`3`), clamping (`0–30`), exact Day 1–5 lifecycle, custom limits (`0, 1, 2, 5`), personal tasks never locked, `undone` or sibling completion breaks streak, non-daily weekend gap does not lock, month/year boundary lookback dates.
  - `taskVisibility.test.ts`: kid locked after `N` days, sibling unlocked, manager previewing locked kid has `isCooldownLocked: true` & `canComplete: true`, personal task stays unlocked, celebration unlocks when all remaining general tasks are locked.
  - `celebration.test.ts`: `lockedGeneralTaskIds` behavior (all remaining locked unlocks; one unlocked remaining stays locked).
  - `analytics.test.ts`: `computeFamilyDaySnapshot` respects `maxConsecutiveTaskDays` for per-kid `celebrationUnlocked`.
- **Firestore Rules emulator tests (`tests/rules/firestore.rules.test.ts`):**
  - Kid blocked on `create` and `undone -> completed` `update` after `3` consecutive prior days (and custom limits like `1`, `2`, `5`).
  - Kid cannot spoof `assignedKidId` / `categoryId` in payload to bypass the General-task check.
  - Kid allowed on Day 5 (gap on Day 4), after sibling completion, after `undone`, when `maxConsecutiveTaskDays == 0`, when `maxConsecutiveTaskDays > 5` (rules do not error on 10-read cap), or on a personal task.
  - Home Manager allowed to override even after `3` consecutive days.
  - Household setting validation accepts `0..30` ints and rejects `< 0`, `> 30`, or non-ints.
- **Build & type checks:** `npm run typecheck`, `npm test`, `npm run build`, `npm run test:rules`.

---

## 7. Left to the Builder

- Exact visual styling, badge colors, spacing, and icon choices within KiddoDo's existing card palette (`CATEGORY_COLORS` / Tailwind tokens).
- Exact wording of the English and Hebrew translation strings, as long as they stay warm, clear, non-punitive, and RTL-friendly.
- Internal helper decomposition in `firestore.rules` and `consecutiveLimit.ts` (e.g., exact helper function names/signatures beyond the behavioral contracts above).
- Whether `HistoryReportsPage.tsx` passes `maxConsecutiveTaskDays` into `computeFamilyDaySnapshot` (it currently does not display `celebrationUnlocked`, so keeping `maxConsecutiveTaskDays` optional preserves compatibility).
