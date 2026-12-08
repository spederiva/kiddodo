# **KiddoDo — Task Difficulty & Difficulty-Level Cooldown (Product Document)**

Product Requirements Document · Feature Specification · Finalized Product Requirements

# **Document Metadata**

* **Product:** KiddoDo (Mobile-first, bilingual EN/HE family task app)  
* **Feature:** Task Difficulty & Difficulty-Level Cooldown (Shared Family Tasks)  
* **Date:** December 8, 2026  
* **Status:** Finalized (Ready for Design & Implementation)  
* **Implementation Scope (Phase 1):** Client-side business logic is acceptable for this phase (technical design to be finalized during implementation).

# **1\. Overview & Problem Statement**

## **Background**

KiddoDo currently limits how many consecutive days a child can claim the exact same shared family (General) task.

## **The "Easy Chore Loophole"**

When a household has multiple easy shared chores (e.g., "Feed the dog", "Water the plants", "Wipe the table"), a child can rotate between different easy tasks day after day and avoid medium or hard shared chores indefinitely.

## **Solution**

1. Add a required difficulty level (Easy, Medium, or Hard) to every shared (General) task, displayed as a subtle visual effort indicator (1, 2, or 3 dots/bars) on task cards.  
2. Replace the current per-task consecutive-day cooldown with a difficulty-level cooldown that tracks consecutive days across all shared tasks of the same difficulty.  
3. Surface an objective Easy / Medium / Hard shared-task contribution breakdown in History & Reports.

## **Product Principles**

* **Calm & Ownership-First:** Strictly calm and ownership-first — zero points, scores, badges, or gamification.  
* **Bilingual Support:** Full English (LTR) and Hebrew (RTL) support across all states and messages.

# **2\. Goals & Non-Goals**

## **Goals**

* Close the "Easy Chore Loophole" by tracking consecutive calendar days by difficulty level across all shared (General) tasks.  
* Require a difficulty level (Easy, Medium, or Hard) on every shared (General) task.  
* Let Home Managers configure consecutive-day limits per difficulty level (including 0 \= no limit), replacing the old single per-task cooldown setting.  
* Show a subtle 1-, 2-, or 3-dot/bar effort indicator on shared task cards so kids can judge effort at a glance.  
* Explain resting tasks clearly to kids with warm, non-punitive English and Hebrew messages.  
* Show objective Easy / Medium / Hard shared-task counts per child in History & Reports.

## **Non-Goals**

* Applying difficulty tags or cooldowns to personal (1-kid) tasks — difficulty tags and cooldowns apply exclusively to shared (General) tasks.  
* Adding points, difficulty weights, scores, or any gamification.  
* ng cross-task difficulty rules inside Firebase Security Rules or standing up Firebase Cloud Functions during Phase 1\.  
* Tracking consecutive scheduled occurrences for non-daily tasks (streaks are strictly evaluated over sequential calendar days).

## **Anti-Goals**

* **Never block completion celebrations:** A child who completes all personal tasks must not be denied the daily celebration when every remaining uncompleted shared task is resting for them.  
* **Never leave children confused:** Avoid cryptic "Locked" notices when a child encounters a resting task they did not personally perform yesterday.  
* **Never break backward compatibility:** Prevent runtime crashes or schema migration requirements for legacy tasks or households lacking difficulty fields.  
* **Never display stale states:** Eliminate discrepancies when a Home Manager retroactively undoes or edits a past completion in Day-by-Day history.

# **3\. Functional Requirements**

## **3.1 Task Difficulty Levels**

* Every task template optionally supports a `difficulty` level: `easy`, `medium`, or `hard`.  
* **Configuration:** Home Managers assign difficulty when creating or editing a task template in **Manage Household \-\> Tasks**.  
* **Legacy Fallback:** Existing task templates without an explicit `difficulty` attribute default gracefully to `medium`.  
* **Visual Scope:** Displayed on task cards as a minimal, non-gamified 1-, 2-, or 3-dot/bar indicator. Visual indicators are displayed on General shared tasks and optionally personal tasks, while cooldown mechanics apply strictly to General shared tasks.

## **3.2 Household Cooldown Configuration**

* Home Managers manage consecutive-day limits in **Manage Household \-\> Settings \-\> Shared Task Difficulty Cooldowns**.  
* Each difficulty level accepts an integer between `0` and `30`, where `0` completely disables cooldown enforcement for that tier.  
* **Default household settings:**  
  * **Easy:** 2 consecutive days  
  * **Medium:** 3 consecutive days  
  * **Hard:** 0 (Unlimited — children are never discouraged from tackling demanding shared tasks)  
* The UI provides quick-select preset chips (`0`, `1`, `2`, `3`, `5`) alongside standard numeric inputs.  
* This configuration supersedes the legacy household-wide `maxConsecutiveTaskDays` field.

## **3.3 Difficulty-Level Cooldown Logic**

* **Eligibility:** Applies strictly to shared General tasks (`category.assignedKidId === null`). Personal tasks are never placed on cooldown.  
* **Streak Evaluation Algorithm:**  
  * Given a child (`kidUid`), target date (`D`), and difficulty level (`L`) with limit `N > 0`:  
  * Evaluate prior calendar days sequentially backwards: `D - 1`, `D - 2`, ..., `D - N`.  
  * A calendar day increments the consecutive streak if and only if the child has at least one completion record on that day where `status === 'completed'`, `completedByUid === kidUid`, and the task is a General task of difficulty `L`.  
  * Break evaluation at the first day without an eligible completion (e.g., day with no completions, an undone task, or a task performed by another family member).  
  * If `priorConsecutiveDays >= N`, all uncompleted General tasks of difficulty `L` transition to resting for `kidUid` on date `D`.  
* **Walkthrough Scenario (Easy Limit \= 2):**  
  * *Monday:* Child completes "Feed the dog" (Easy) \-\> Allowed (Streak \= 1).  
  * *Tuesday:* Child completes "Water the plants" (Easy) \-\> Allowed (Streak \= 2).  
  * *Wednesday:* All Easy shared tasks ("Feed the dog", "Water the plants", "Wipe the table") enter resting state for Child. Medium and Hard shared tasks remain open. Siblings may still claim Easy tasks.  
  * *Thursday:* Because Child performed 0 Easy shared tasks on Wednesday, the streak resets to 0\. All Easy shared tasks unlock.  
* **Historical Snapshotting:** When a task is marked complete, write the task's current difficulty directly to the `taskCompletion` document. If missing on older records, fall back to the template's current difficulty. Subsequent changes to a template's difficulty will not mutate historical streaks.  
* **Dynamic Reactivity:** Streaks are computed on demand from the completion dataset; any retroactive correction made by a Home Manager immediately recalculates today's availability.

## **3.4 Celebration Logic & Home Manager Override**

* **Celebration Unlock:** Reuses the centralized `lockedGeneralTaskIds` pipeline across Today and Family Dashboard views.  
  * If a child finishes all assigned personal tasks and *every* remaining uncompleted General task is on cooldown for them \-\> Daily celebration unlocks ("All done for today\! Great job\!").  
  * If a child finishes all personal tasks but *at least one* shared task remains open and off cooldown (e.g., Medium or Hard) \-\> Celebration remains pending, gently directing attention to available contributions.  
* **Home Manager Override:** When a Home Manager previews a child's interface via `/today`, resting tasks remain interactive, accompanied by a subtle manager banner. Completing a task in this state retains manager attribution (`completedByUid = manager.uid`), which completes the chore for the household while allowing the previewed child's streak to cleanly reset tomorrow.

# **4\. User Experience (UX) & Localization (EN LTR / HE RTL)**

## **4.1 Visual Effort Indicator**

* Displayed as 1, 2, or 3 subtle dots or horizontal ticks placed unobtrusively within the task card layout.  
* Colors derive from neutral UI slate palettes, maintaining harmony across all 8 KiddoDo category color themes without introducing competing or game-like accents.  
* Full accessibility support via `aria-label` tags (e.g., `Effort: Easy`, `Effort: Medium`, `Effort: Hard`).

## **4.2 Resting State Messaging on /today**

| Perspective | Context / Condition | English (LTR) | Hebrew (RTL) |
| :---- | :---- | :---- | ----- |
| **Child View** | Higher difficulty tasks available | "You've done Easy family tasks 2 days in a row — try a Medium or Hard one today\!" | "ביצעת משימות משפחתיות ברמה קלה במשך 2 ימים ברציפות — נסה משימה ברמה בינונית או מאתגרת היום\!" |
| **Child View** | No higher difficulty tasks available | "You've done {difficulty} family tasks {count} days in a row — resting today\!" | "ביצעת משימות משפחתיות ברמת {difficulty} במשך {count} ימים ברציפות — נחות היום\!" |
| **Manager View** | Previewing child on `/today` | "Resting for {name} ({difficulty} family tasks done {count} days in a row) — managers can override." | "במנוחה עבור {name} (משימות משפחתיות ברמת {difficulty} בוצעו {count} ימים ברציפות) — מנהלים יכולים לעקוף." |

* **Card Styling:** Resting cards use muted opacity and disable the primary completion button. Inline messaging is clearly visible, and task comment threads remain fully accessible.

## **4.3 History & Reports (/history)**

* **Day-by-Day Tab:** Renders the 1-, 2-, or 3-dot difficulty indicator alongside each historical item.  
* **Weekly & Monthly Reports Tab:** Integrates an objective "Shared Tasks by Difficulty" summary module showing individual counts of Easy, Medium, and Hard shared tasks completed. No weighted scoring or composite index is calculated.

## **4.4 Household Management (/manage)**

* **Tasks Tab:** The Create/Edit Task dialog incorporates a 3-way segmented control (Easy · Medium · Hard) equipped with dot indicators. Difficulty levels are clearly visible in the central task list.  
* **Settings Tab:** Replaces the legacy `maxConsecutiveTaskDays` field with a dedicated card containing independent inputs (0–30) and quick-select chips (`0`, `1`, `2`, `3`, `5`) for each difficulty tier.

# **5\. Product Acceptance Criteria**

* Every new shared (General) task requires choosing Easy, Medium, or Hard; existing shared tasks default to Medium.  
* Personal (1-kid) tasks have no difficulty tag and are never placed on cooldown.  
* Rotating across different Easy shared tasks on Day 1 and Day 2 locks all Easy shared tasks on Day 3 (with default Easy \= 2), while Medium and Hard tasks stay available.  
* Completing multiple Easy shared tasks on the same day counts as 1 calendar day toward the streak.  
* Skipping a day, having a sibling do the task, or a Home Manager undoing a past completion resets the streak appropriately.  
* Setting a difficulty level's limit to 0 allows unlimited consecutive days for that level.  
* Daily celebration unlocks if personal tasks are done and all remaining shared tasks are resting; stays locked if an unlocked shared task remains.  
* 5Home Managers can override resting tasks when previewing a child.  
* History & Reports accurately shows Easy, Medium, and Hard shared-task counts per child without any points or gamification.  
* All screens, indicators, and messages work cleanly in both English (LTR) and Hebrew (RTL).

