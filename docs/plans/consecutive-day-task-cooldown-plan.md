# Consecutive-Day Task Cooldown Limit

## Goal Description

Prevent kids from repeatedly claiming the same **shared family (General) task** for more than a configurable number of consecutive calendar days (default: **3 days**).

For example, with the default limit of `3`:
- **Days 1, 2, 3**: Kid completes shared Task 1 each day → allowed.
- **Day 4**: Task 1 is **disabled** for that kid on `/today` with an explanation badge (other kids can still complete it, and Home Managers can still override it).
- **Day 5**: Because the kid did not complete Task 1 on Day 4, their consecutive streak resets to `0` → Task 1 is **enabled** again.

Key confirmed requirements:
1. **Scope**: Applies to **Shared family (General) tasks only** (`category.assignedKidId === null`). Personal (1-kid) daily routines remain completable every day.
2. **Counting method**: **Calendar days in a row** (`date - 1`, `date - 2`, …, `date - N`). Only `status === 'completed'` records attributed to `completedByUid === kidUid` count (`'undone'` breaks the streak).
3. **Configuration & bounds**: Configurable per household under **Manage → Settings & trash** (`maxConsecutiveTaskDays`, default `3`, range `0–30`, where `0` disables the limit). Existing household documents without the field default gracefully to `3`.
4. **Permissions**: **Home Managers** can always override and mark a cooldown-locked task as done. When previewing a kid on `/today`, managers still see an informational notice that the task is disabled for that kid.

```mermaid
flowchart LR
  D1["Day 1\nStreak: 0 < 3\nEnabled -> Done"] --> D2["Day 2\nStreak: 1 < 3\nEnabled -> Done"]
  D2 --> D3["Day 3\nStreak: 2 < 3\nEnabled -> Done"]
  D3 --> D4["Day 4\nStreak: 3 >= 3\nDisabled for Kid"]
  D4 --> D5["Day 5\nDay 4 not done -> Streak: 0\nEnabled Again"]
```

---

## User Review Required

> [!IMPORTANT]
> **Firestore Rules Enforcement Range (`1–5` days) vs. Transaction Enforcement (`1–30` days)**
> Firestore Security Rules do not support loops and cap document accesses (`get()`/`exists()`) at **10 per request**.
> - `completeTaskTransactional` atomically enforces the consecutive-day limit for **any** configured value (`1–30`).
> - `firestore.rules` additionally enforces the limit server-side for `maxConsecutiveTaskDays` values `1..5` (covering the default `3` and typical household settings while staying safely within the 10-access budget). Values `6..30` remain enforced by the client transaction and UI without triggering Firestore's 10-access rule limit.

> [!NOTE]
> **Celebration Banner Behavior**
> If a kid finishes all their personal tasks and every remaining uncompleted shared family task today is on cooldown for them, the **"All done for today!"** celebration still unlocks (both on `/today` and on the Family Dashboard).

---

## Proposed Changes

### Domain Layer

#### [MODIFY] [models.ts](file:///Users/sebastianp/Developer/kiddodo/src/types/models.ts)
Add the optional household setting to `Household` (optional for backward compatibility with existing Firestore documents):

```ts
export interface Household {
  id: string;
  name: string;
  defaultLang: string;
  workweekDays: number[]; // e.g. [0,1,2,3,4] or [1,2,3,4,5]
  timezone: string;
  maxConsecutiveTaskDays?: number; // Default: 3; 0 = no limit (General tasks only)
  createdByUid: string;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}
```

#### [NEW] [consecutiveLimit.ts](file:///Users/sebastianp/Developer/kiddodo/src/domain/consecutiveLimit.ts)
Create a pure, testable domain module encapsulating all consecutive-day streak and cooldown logic:
- `DEFAULT_MAX_CONSECUTIVE_TASK_DAYS = 3`
- `MAX_CONSECUTIVE_TASK_DAYS_UPPER_BOUND = 30`
- `resolveMaxConsecutiveTaskDays(value?: number | null): number` — returns `3` if null/undefined/NaN; otherwise floors and clamps to `[0, 30]`.
- `getLookbackStartDate(dateStr: string, maxConsecutiveDays: number): string` — returns `maxConsecutiveDays > 0 ? shiftDate(dateStr, -maxConsecutiveDays) : dateStr` so Firestore subscriptions only fetch the exact lookback window needed.
- `countPriorConsecutiveDays({ taskId, kidUid, dateStr, completions, maxDaysToCheck }): number` — checks `date - 1`, `date - 2`, …, `date - maxDaysToCheck` sequentially and stops at the first gap (missing doc, `status !== 'completed'`, or `completedByUid !== kidUid`).
- `isTaskOnConsecutiveCooldown({ taskId, isGeneral, kidUid, dateStr, completions, maxConsecutiveTaskDays })` — returns `{ isLocked, priorConsecutiveDays, limit }`. Always returns `isLocked: false` for personal tasks (`!isGeneral`) or when `limit === 0`.

#### [MODIFY] [celebration.ts](file:///Users/sebastianp/Developer/kiddodo/src/domain/celebration.ts)
Add optional `lockedGeneralTaskIds?: ReadonlySet<string>` to `CelebrationInput`. Uncompleted general tasks whose IDs are in `lockedGeneralTaskIds` do not count as remaining doable general tasks, so a kid is never blocked from unlocking the daily celebration due to cooldowns.

#### [MODIFY] [taskVisibility.ts](file:///Users/sebastianp/Developer/kiddodo/src/domain/taskVisibility.ts)
- Accept optional `maxConsecutiveTaskDays?: number` in `BuildKidDayViewInput`.
- Extend `VisibleTaskItem` with:
  - `isCooldownLocked: boolean` — `true` when the task is uncompleted today, is a General task, and `kidUid` has reached the household's consecutive-day limit.
  - `priorConsecutiveDays: number` — consecutive prior calendar days completed by `kidUid`.
  - `canComplete: boolean` — `!isCompleted && (!isCooldownLocked || viewerRole === 'home_manager')`.
- Collect `lockedGeneralTaskIds` for locked uncompleted general tasks and pass to `isCelebrationUnlocked`.
- Keep existing `c.date === dateStr` filtering for today's completions so multi-day `completions` arrays work without side effects.

#### [MODIFY] [analytics.ts](file:///Users/sebastianp/Developer/kiddodo/src/domain/analytics.ts)
- Accept optional `maxConsecutiveTaskDays?: number` in `computeFamilyDaySnapshot`.
- For each kid snapshot, compute `lockedGeneralTaskIds` from the lookback completions and pass it into `isCelebrationUnlocked` so `FamilyDashboardPage` stays consistent with `TodayPage`.

---

### Services & Security Rules

#### [MODIFY] [householdService.ts](file:///Users/sebastianp/Developer/kiddodo/src/services/householdService.ts)
- In `createHousehold`: accept optional `maxConsecutiveTaskDays?: number` and persist `resolveMaxConsecutiveTaskDays(input.maxConsecutiveTaskDays)` (default `3`).
- In `updateHouseholdSettings`: include `'maxConsecutiveTaskDays'` in the allowed `patch` union (`Pick<Household, 'name' | 'defaultLang' | 'workweekDays' | 'timezone' | 'maxConsecutiveTaskDays'>`).

#### [MODIFY] [taskService.ts](file:///Users/sebastianp/Developer/kiddodo/src/services/taskService.ts)
- Update `completeTaskTransactional`:
  - Accept optional `actorRole?: UserRole`.
  - Widen return type to `Promise<'completed' | 'already_completed' | 'cooldown_locked'>`.
  - Inside `runTransaction`: when `actorRole === 'kid'` and `category.assignedKidId === null`, read the household document to get `maxConsecutiveTaskDays`, compute `prevDates = [date - 1, ..., date - limit]`, read those completion docs in parallel inside the transaction, and return `'cooldown_locked'` without writing if all `limit` prior days were completed by `completedForUid ?? actor.uid`.
  - Managers (`actorRole === 'home_manager'`) skip the cooldown block and can override freely.

#### [MODIFY] [firestore.rules](file:///Users/sebastianp/Developer/kiddodo/firestore.rules)
- Add `validConsecutiveDaysSetting(data)` check on `/households/{hid}` `create` and `update` to ensure `maxConsecutiveTaskDays` (if present) is an `int` in `[0, 30]`.
- Add helper functions to compute prior calendar dates from the matched `isTodayWindow(dateStr)` base timestamp (`baseTs - duration.value(daysAgo * 24, 'h')`), check whether the task's category has `assignedKidId == null`, and reject kid `create` / re-complete (`undone -> completed`) `update` operations on `/households/{hid}/taskCompletions/{completionId}` when `1 <= limit <= 5` and the kid completed all `limit` immediately prior calendar days.
- Leave `isHomeManager(hid)` completely unrestricted (managers can override).

---

### UI & Localization

#### [MODIFY] [TodayPage.tsx](file:///Users/sebastianp/Developer/kiddodo/src/pages/TodayPage.tsx)
- Subscribe to completions across `[getLookbackStartDate(todayDateStr, maxConsecutiveDays), todayDateStr]` instead of only `[todayDateStr, todayDateStr]`.
- Pass `maxConsecutiveTaskDays` to `buildKidDayView`.
- In `handleComplete`:
  - Guard with `if (!item.canComplete) return;`.
  - Pass `actorRole: profile.role ?? 'kid'` to `completeTaskTransactional`.
  - Fix the `already_completed` lookup to match `c.date === todayDateStr && c.taskId === item.task.id` (since `completions` now includes lookback days).
  - Handle `'cooldown_locked'` by displaying a friendly toast notification.
- In `renderTaskCard`:
  - When `item.isCooldownLocked` is true:
    - For kids (`!item.canComplete`): show a clear muted card state with a `Clock` badge explaining `"Resting today — done {count} days in a row. Available tomorrow!"` and disable the **Mark as done** button (`disabled={busyTaskId === item.task.id || !item.canComplete}`).
    - For Home Managers (`item.canComplete`): display an informational note (`"Disabled for {name} (done {count} days in a row) — managers can override"`) while keeping **Mark as done** enabled.

#### [MODIFY] [FamilyDashboardPage.tsx](file:///Users/sebastianp/Developer/kiddodo/src/pages/FamilyDashboardPage.tsx)
- Subscribe to completions across `[getLookbackStartDate(todayDateStr, maxConsecutiveDays), todayDateStr]`.
- Pass `maxConsecutiveTaskDays` to `computeFamilyDaySnapshot`.

#### [MODIFY] [ManageHouseholdPage.tsx](file:///Users/sebastianp/Developer/kiddodo/src/pages/ManageHouseholdPage.tsx)
- In the **Settings & trash** tab:
  - Add `hMaxConsecutiveDays` state synced from `resolveMaxConsecutiveTaskDays(household.maxConsecutiveTaskDays)`.
  - Add a **Max consecutive days for shared tasks** field (`type="number"`, `min={0}`, `max={30}`) with quick preset buttons (`0` No limit, `2`, `3` Default, `5`) and explanatory helper text.
  - Persist `maxConsecutiveTaskDays` in `handleSaveSettings`.

#### [MODIFY] [en.ts](file:///Users/sebastianp/Developer/kiddodo/src/i18n/defaults/en.ts) & [he.ts](file:///Users/sebastianp/Developer/kiddodo/src/i18n/defaults/he.ts)
Add English and Hebrew strings for:
- `manage.maxConsecutiveDaysLabel`
- `manage.maxConsecutiveDaysHelp`
- `manage.maxConsecutiveDaysUnlimited`
- `manage.maxConsecutiveDaysDefault`
- `today.cooldownKidNotice`
- `today.cooldownManagerNotice`
- `today.cooldownToast`
- `today.unavailableToday`

#### [MODIFY] [seed-emulator.mjs](file:///Users/sebastianp/Developer/kiddodo/scripts/seed-emulator.mjs)
Include `maxConsecutiveTaskDays: 3` on the seeded `demo-family` household document.

---

### Tests

#### [NEW] [consecutiveLimit.test.ts](file:///Users/sebastianp/Developer/kiddodo/src/domain/__tests__/consecutiveLimit.test.ts)
Unit tests covering:
- Default fallback (`undefined`/`null` → `3`) and clamping (`0` → unlimited, negative → `0`, `>30` → `30`).
- Exact 5-day lifecycle: Day 1–3 allowed, Day 4 locked, Day 5 enabled again.
- Custom household limits (`0`, `1`, `2`, `5`).
- Personal tasks (`isGeneral: false`) are never locked even after 3+ consecutive days.
- Undone completion (`status: 'undone'`) or completion by a different kid breaks the streak.
- Non-daily tasks (e.g., weekdays across a weekend gap) do not lock on Monday because calendar days are not consecutive.
- Lookback start date calculation across month/year boundaries.

#### [MODIFY] [taskVisibility.test.ts](file:///Users/sebastianp/Developer/kiddodo/src/domain/__tests__/taskVisibility.test.ts)
Add tests verifying:
- `isCooldownLocked` and `canComplete === false` for a kid after 3 consecutive days of a General task.
- Sibling kid still has `isCooldownLocked === false` and `canComplete === true`.
- Home Manager previewing the locked kid sees `isCooldownLocked === true` and `canComplete === true` (override).
- Personal task done 3 days in a row remains `isCooldownLocked === false` and `canComplete === true`.
- Celebration unlocks when personal tasks are done and the only remaining uncompleted general task is cooldown-locked.

#### [MODIFY] [celebration.test.ts](file:///Users/sebastianp/Developer/kiddodo/src/domain/__tests__/celebration.test.ts)
Add tests for `lockedGeneralTaskIds` unlocking celebration when all remaining uncompleted general tasks are locked, while still blocking celebration when another unlocked general task remains.

#### [MODIFY] [firestore.rules.test.ts](file:///Users/sebastianp/Developer/kiddodo/tests/rules/firestore.rules.test.ts)
Add emulator-backed Firestore Security Rules tests verifying:
- Kid **blocked** from creating (or re-completing from `undone`) a General task completion after `3` consecutive prior days (and with custom household limit like `1` or `2`).
- Kid **allowed** on Day 5 (gap on Day 4), or when another kid did one of the prior days, or when one of the prior days is `'undone'`.
- Kid **allowed** when `maxConsecutiveTaskDays` is `0` (no limit) or when the task is a **Personal** task.
- **Home Manager** **allowed** to override and mark a General task done even after 3 consecutive days.
- Validation of `maxConsecutiveTaskDays` range (`0..30`) on household updates.

---

## Verification Plan

### Automated Tests
Run the full verification suite:
```bash
npm run typecheck
npm test
npm run build
npm run test:rules
```

### Manual Verification
1. Start emulators (`npm run emulators`) + seed (`npm run seed`) + app (`npm run dev:local`).
2. Log in as a Home Manager (`parent1@kiddodo.local`), open **Manage → Settings & trash**, verify **Max consecutive days for shared tasks** defaults to `3`, change to `2` and back to `3`, and save.
3. Complete a shared family task for Daniel on 3 consecutive past days via **History → Day by day** (Days -3, -2, -1).
4. Log in as Daniel (`daniel@kiddodo.local`), open **Today**:
   - Verify the shared task shows the cooldown notice and its **Mark as done** button is disabled.
   - Verify Daniel's personal task ("Make my bed", seeded for 6 consecutive days) is still enabled.
5. Log in as Maya (`maya@kiddodo.local`): verify the same shared task IS enabled for Maya.
6. Log in as Home Manager (`parent1@kiddodo.local`), preview Daniel on **Today**: verify the manager sees the cooldown notice for Daniel and can still override via **Mark as done**.
7. Undo one of Daniel's prior 3 days in **History**, return to Daniel's **Today** view, and verify the shared task is immediately enabled again.
