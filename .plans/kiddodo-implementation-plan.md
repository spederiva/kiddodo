# KiddoDo — Implementation Plan

## Goal Description

Build **KiddoDo**, a mobile-first, bilingual (**English LTR** & **Hebrew RTL**) family task management **Progressive Web App (PWA)** running permanently on the **$0/month Firebase Spark Plan** (Firebase Hosting + Firebase Authentication + Cloud Firestore with offline IndexedDB persistence, zero Cloud Functions or custom backend servers).

Parents (**Home Managers**) organize a household, configure their workweek, invite family members via shareable links, create color-coded **General** (shared) or **1-Kid** categories, define recurring or one-time tasks, and review/manage daily history and objective analytics. Kids sign in with Google, see a calm, child-friendly **Today** checklist, complete or undo tasks with one tap, exchange household comments, check the live **Family Single-Screen Dashboard**, and view their weekly/monthly progress. **System Administrators** onboard households and manage live UI translations via a built-in localization CMS—and can simultaneously serve as a **Home Manager** for their own family using a single Google account.

All requirements incorporate:
* [kiddodo_prd_v3_1.md](file:///Users/sebastianp/Developer/kiddodo/documentation/kiddodo_prd_v3_1.md)
* the brand logos ([kiddodo logo.png](file:///Users/sebastianp/Developer/kiddodo/documentation/kiddodo%20logo.png), [kiddodo - PWA.png](file:///Users/sebastianp/Developer/kiddodo/documentation/kiddodo%20-%20PWA.png))
* the installed [design-taste-frontend](file:///Users/sebastianp/Developer/kiddodo/.agents/skills/design-taste-frontend/SKILL.md) UI craft guidelines, and your clarified design decisions.

---

## User Review Required

> [!IMPORTANT]
> **Confirmation on `holidays` and `currentMood` (PRD Section 6):** Because neither `holidays` nor `currentMood` was selected during discovery, this v1 plan keeps the scope focused on tasks, comments, family dashboard, day-by-day history, and weekly/monthly reports (omitting `holidays` and `currentMood`). Both can be added cleanly in v1.1 if you want them—let me know before approval if either should be included now.

> [!WARNING]
> **Local Machine Prerequisite for Firebase Emulators:** Your machine currently has **Node `v22.15.0`** (great) and **OpenJDK `17.0.21`**, and `firebase-tools` is not installed globally. Recent versions of the Firebase Firestore Emulator require **Java 21+**. During setup, we will install `firebase-tools` as a project `devDependency` (`npx firebase`), and you will either need **OpenJDK 21** (`brew install openjdk@21`) or we can pin `firebase-tools` to a JDK-17-compatible release—please let me know your preference.

> [!NOTE]
> **Celebratory Feedback Edge Case:** Per your decision, *"All done for today! Great job!"* triggers when a kid finishes all of their personal tasks today **and** that kid has completed at least **1 general task** (or automatically if 0 general tasks are scheduled today). To prevent an impossible state when siblings finish every scheduled general task first, the celebration will also unlock if **0 uncompleted general tasks remain** and the kid has finished all personal tasks (and at least 1 task was scheduled today).

---

## Architecture Overview

```mermaid
flowchart TB
    subgraph Client["KiddoDo PWA (React 19 + TS + Vite + Tailwind + Workbox)"]
        UI["Views: Today | Family Dashboard | History & Reports | Manager | System Admin"]
        Domain["Pure Domain Engine (src/domain/*)\nRecurrence • Visibility • Celebration • Analytics • Date/TZ"]
        I18n["Bi-Directional i18n Engine (en LTR / he RTL)\nBundled Defaults + Live Firestore Overrides"]
        Cache["Firestore SDK (persistentLocalCache / IndexedDB)\nOffline Reads & Queued Writes"]
        UI --> Domain
        UI --> I18n
        UI --> Cache
    end

    subgraph Firebase["Firebase Spark Plan ($0/month) — or Local Emulator Suite"]
        Hosting["Firebase Hosting\nStatic Assets + PWA SW + Custom Domain SSL"]
        Auth["Firebase Auth\nGoogle Sign-In Only + browserLocalPersistence"]
        Rules["Firestore Security Rules\nRBAC + Tenant Isolation + Atomic Invite Redemption"]
        DB[("Cloud Firestore\nsystemAdmins • users • invites\ntranslations • households/*")]
        Cache <-->|Realtime onSnapshot / Writes| Rules
        Rules --> DB
        UI <--> Auth
    end

    Hosting -.->|Serves PWA| Client
```

### Key Architectural Decisions

1. **Zero Cloud Functions ($0 Spark Guarantee):**
   - **On-read task generation:** Task templates store recurrence rules; daily checklists and historical views are computed purely client-side for any `YYYY-MM-DD` date.
   - **Atomic, server-enforced invite redemption:** High-entropy invite tokens (`invites/{token}`) are redeemed via a 2-write Firestore batch (`users/{uid}` + `invites/{token}`) verified atomically by Firestore Security Rules using `get()` and `getAfter()`, preventing role spoofing or token reuse without backend code.
   - **Shareable invites:** Home Managers and System Admins copy an invite URL or tap **Share via WhatsApp / Native Share API** (`navigator.share`).
   - **Dual-role System Admin + Home Manager:** Platform admin status is authorized via `systemAdmins/{email}` (and mirrored as `isSystemAdmin: true` on `users/{uid}`), orthogonal to `householdId` and `role: 'home_manager' | 'kid'`. One Google account can manage the platform and be a parent in its own family.
   - **Bundled SVG avatars:** 16 playful, original built-in SVG avatars bundled directly into the app—zero Cloud Storage bucket usage.
2. **Two Category Types Only (No Multi-Kid Categories):**
   - `assignedKidId: null` → **General (shared)** category visible to all kids; 1 completion finishes the task for the whole household and moves it out of the active list into "Completed Today" (showing who did it; only the completer or a Home Manager can Undo).
   - `assignedKidId: "<kidUid>"` → **Personal (1-kid)** category visible only to that kid on `/today` (and to everyone on `/dashboard` and `/manage`).
   - Because every task has **at most 1 completion per date**, completion documents use deterministic IDs: `households/{householdId}/taskCompletions/{YYYY-MM-DD}_{taskId}`. Simultaneous taps on a general task use a Firestore transaction so two kids never overwrite each other.

---

## Firestore Data Model & Security Rules

### 1. Collections & TypeScript Schemas (`src/types/models.ts`)

| Collection Path | Purpose | Key Fields |
| :--- | :--- | :--- |
| `systemAdmins/{email}` | Authoritative platform admin registry (bootstrapped once in Console / emulator seed) | `email`, `createdAt` |
| `users/{uid}` | Minimal-PII user profile | `uid`, `email`, `displayName`, `avatarId`, `preferredLang`, `isSystemAdmin`, `householdId`, `role` (`'home_manager' \| 'kid' \| null`), `inviteToken`, `createdAt`, `updatedAt`, `deletedAt` |
| `invites/{token}` | Unguessable 24-char shareable invite links | `token`, `householdId`, `householdName`, `targetRole`, `invitedLabel`, `targetEmail` (optional), `status` (`'pending' \| 'accepted' \| 'revoked'`), `invitedByUid`, `acceptedByUid`, `expiresAt`, `createdAt` |
| `translations/{langCode}` | Dynamic Multi-Language CMS overrides (`en`, `he`, + custom) | `langCode`, `name`, `dir` (`'ltr' \| 'rtl'`), `enabled`, `strings: Record<string, string>`, `updatedAt`, `updatedByUid` |
| `households/{householdId}` | Isolated family tenant | `name`, `defaultLang`, `workweekDays: number[]` (e.g. `[0,1,2,3,4]` or `[1,2,3,4,5]`), `timezone`, `createdByUid`, `createdAt`, `updatedAt`, `deletedAt` |
| `households/{hid}/categories/{catId}` | Color-coded General or 1-Kid categories | `name`, `color` (`blue\|green\|orange\|pink\|purple\|red\|teal\|yellow`), `icon`, `assignedKidId: string \| null`, `sortOrder`, `createdAt`, `updatedAt`, `deletedAt` |
| `households/{hid}/taskTemplates/{taskId}` | Task definitions & recurrence rules | `title`, `description`, `categoryId`, `recurrence`, `activeFrom` (`YYYY-MM-DD`), `sortOrder`, `createdByUid`, `createdAt`, `updatedAt`, `deletedAt` |
| `households/{hid}/taskCompletions/{date}_{taskId}` | Daily completion record (deterministic ID) | `taskId`, `categoryId`, `assignedKidId`, `date` (`YYYY-MM-DD`), `status` (`'completed' \| 'undone'`), `completedByUid`, `markedByUid`, `completedAt`, `undoneAt`, `undoneByUid` |
| `households/{hid}/taskComments/{commentId}` | Household-visible comments scoped to task + date | `taskId`, `date` (`YYYY-MM-DD`), `authorUid`, `authorName`, `authorAvatarId`, `text` (max 500 chars), `createdAt`, `deletedAt` |
| `households/{hid}/auditLogs/{logId}` | Append-only audit trail | `action`, `actorUid`, `actorName`, `targetType`, `targetId`, `metadata`, `createdAt` |

```ts
// Recurrence union (src/types/models.ts)
export type TaskRecurrence =
  | { type: 'daily' }
  | { type: 'weekdays' } // resolved against household.workweekDays
  | { type: 'days_of_week'; days: number[] } // 0 = Sun .. 6 = Sat
  | { type: 'one_time'; date: string }; // YYYY-MM-DD
```

### 2. Firestore Security Rules Strategy (`firestore.rules`)

- **Default deny:** Unauthenticated requests are denied everywhere (the sign-in screen uses bundled `en`/`he` defaults before auth and loads live `translations` right after sign-in).
- **System Admin (`isSystemAdmin()`):** Verified via `exists(/databases/$(database)/documents/systemAdmins/$(request.auth.token.email))`. Full access to `systemAdmins`, `households` (create/read/list), `translations` (read/write), and initial `home_manager` invites.
- **Tenant Isolation (`isMember(hid)` & `isHomeManager(hid)`):** Verified via `get(/databases/$(database)/documents/users/$(request.auth.uid))` matching `householdId == hid` and `deletedAt == null`.
- **Home Manager Permissions:**
  - Read/write `households/{hid}` settings (`name`, `defaultLang`, `workweekDays`, `timezone`).
  - Full CRUD + soft-delete/restore on `categories`, `taskTemplates`, `invites` (scoped to `hid`), and household `users` (displayName, avatarId, role, soft-delete—never `isSystemAdmin`).
  - Create/update `taskCompletions` for **any date** (today or past dates for retroactive fixes) and create `taskComments`.
  - Read `auditLogs` (append-only: `update`/`delete` denied for everyone).
- **Kid Permissions:**
  - Read household doc, household members, `categories`, `taskTemplates`, `taskCompletions`, `taskComments`, `translations`.
  - Update **only** their own `users/{uid}` fields: `preferredLang`, `avatarId` (cannot change `role`, `householdId`, `isSystemAdmin`, `deletedAt`).
  - Create `taskCompletions/{date}_{taskId}` **only for today** (validated within a safe ±14h UTC timezone window around `request.time`, with exact household-timezone enforcement in client logic), setting `completedByUid == request.auth.uid` and `markedByUid == request.auth.uid`.
  - Update `taskCompletions/{date}_{taskId}` (Undo / Re-complete) **only for today**:
    - May undo (`completed` → `undone`) only if `resource.data.completedByUid == request.auth.uid`.
    - May re-complete (`undone` → `completed`) only when setting `completedByUid == request.auth.uid`.
  - Create `taskComments` with `authorUid == request.auth.uid` and append `auditLogs` entries with `actorUid == request.auth.uid`.
- **Invite Redemption Rule:**
  - `invites/{token}`: `get` allowed for signed-in users who know the unguessable token; `list` restricted to System Admin or Home Manager of that `householdId`.
  - Atomic batch verification using `getAfter()`: `users/{uid}` creation/join succeeds only when `invites/{token}` transitions `pending` → `accepted` with `acceptedByUid == request.auth.uid`, matching `householdId`/`targetRole`, unexpired `expiresAt`, and matching `targetEmail` (if specified).

### 3. Soft-Delete & Recovery Policy (30–90 Days, Serverless)

- Deleting a user, category, or task sets `deletedAt = serverTimestamp()`.
- Soft-deleted items disappear from active checklists while preserving historical completion integrity and display labels.
- Home Managers have a **Trash / Restore** tab in `/manage` showing soft-deleted items with days remaining in a 60-day recovery window, allowing **Restore** or manual **Permanent Purge** (anonymizing user PII if purged).

---

## UI & Design System (`design-taste-frontend` / Taste-Skill Aligned)

Following [design-taste-frontend/SKILL.md](file:///Users/sebastianp/Developer/kiddodo/.agents/skills/design-taste-frontend/SKILL.md) and `references/system.md`, adapted for a daily family PWA:

- **One Strict System:** Unified spacing scale (`4, 8, 12, 16, 24, 32, 48px`), unified `round` radius family (`10px` controls / `16px` cards / `24px` containers), `1px` warm hairline borders, zero generic AI gradients or visual clutter.
- **Brand Palette Anchored in Your Logos:**
  - **90–95% clean neutral surfaces:** `#F7FAFA` app canvas, `#FFFFFF` elevated cards, `#DCE7E7` subtle hairlines.
  - **Primary ink & main action:** Deep logo navy `#0C3B56` (contrast > 11:1 on white).
  - **Brand highlight:** Logo turquoise `#38C9C9` (focus rings, brand accents, celebratory highlights) and warm logo brown `#4B2314` / `#4E626E` for secondary text (≥ 4.5:1).
  - **8 Kid-Friendly Category Tokens:** Accessible tint + strong border/badge pairs for `Blue`, `Green`, `Orange`, `Pink`, `Purple`, `Red`, `Teal`, and `Yellow` so kids instantly recognize categories without clashing backgrounds.
  - **Brand Assets Preserved in Full Color:** `kiddodo logo.png` in top header & sign-in screen; `kiddodo - PWA.png` for favicon, Apple touch icon, and PWA manifest icons (`192x192`, `512x512`).
- **Typography:** `Rubik` (Latin + Hebrew, rounded friendly terminals matching the KiddoDo wordmark), `16px+` readable task titles and descriptions, `13px` minimum labels, never compressed text.
- **Native Bi-Directional Layout (LTR & RTL):** Strict CSS logical properties (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`, `text-start`, `text-end`) across every component; automatic `<html dir="rtl" lang="he">` / `<html dir="ltr" lang="en">` switching and directional icon mirroring.
- **Child-Friendly Ergonomics & Tactile Motion:**
  - `48px` minimum tap targets for **Mark as Done** / **Undo** buttons.
  - Subtle `2px` card hover lift on desktop, tactile press (`scale(0.98)`) on tap, smooth checkmark transition, and a warm celebratory *"All done for today! Great job!"* banner—strictly zero gamification (no points, streaks, or badges).

---

## Proposed Changes (Planned File & Module Structure)

### Component 1: Project Scaffolding, Firebase & PWA Config

#### [NEW] `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`
- React 19, TypeScript, Vite, Tailwind CSS v4, `react-router-dom`, `firebase` (v11 modular SDK), `lucide-react`, `vite-plugin-pwa` (Workbox precaching + `manifest.json` with `display: "standalone"` and icons generated from [kiddodo - PWA.png](file:///Users/sebastianp/Developer/kiddodo/documentation/kiddodo%20-%20PWA.png)).
- Dev dependencies: `vitest`, `@testing-library/react`, `@firebase/rules-unit-testing`, `firebase-tools`.
- NPM scripts:
  - `dev` — Vite dev server (connects to local Firebase Emulators when `VITE_USE_EMULATORS=true`)
  - `emulators` — starts Auth, Firestore, and Hosting emulators (`npx firebase emulators:start`)
  - `seed` — seeds local emulators with realistic test family data (`node scripts/seed-emulator.mjs`)
  - `test` — runs Vitest unit tests
  - `test:rules` — runs Firestore Security Rules tests against the Firestore Emulator
  - `typecheck` & `build` — strict TypeScript check + production PWA build

#### [NEW] `firebase.json`, `.firebaserc`, `firestore.rules`, `firestore.indexes.json`, `.env.example`
- Hosting SPA rewrite (`** -> /index.html`), cache headers for hashed assets, emulator ports (`auth: 9099`, `firestore: 8080`, `hosting: 5000`, `ui: 4000`).
- Composite Firestore indexes for `taskCompletions` (`date` range queries), `taskComments` (`date`, `createdAt`), and `auditLogs` (`createdAt desc`).

#### [NEW] `public/brand/` & `scripts/prepare-icons.mjs`
- Copy [kiddodo logo.png](file:///Users/sebastianp/Developer/kiddodo/documentation/kiddodo%20logo.png) and generate crisp PWA icons (`icon-192.png`, `icon-512.png`, `apple-touch-icon.png`) from [kiddodo - PWA.png](file:///Users/sebastianp/Developer/kiddodo/documentation/kiddodo%20-%20PWA.png).

---

### Component 2: Core Domain Engine (Pure TypeScript, Zero Firebase Dependency)

#### [NEW] `src/types/models.ts`
- All TypeScript interfaces (`UserProfile`, `Household`, `Category`, `CategoryColor`, `TaskTemplate`, `TaskRecurrence`, `TaskCompletion`, `TaskComment`, `Invite`, `AuditLog`, `TranslationDoc`).

#### [NEW] `src/domain/dateUtils.ts`
- Timezone-aware `getLocalDateString(date, timezone)`, `shiftDate(dateStr, days)`, `getDayOfWeek(dateStr)`, `getWeekDates(anchorDate, weekStartDay)`, `getMonthDates(year, month)`.

#### [NEW] `src/domain/recurrence.ts`
- `isTaskScheduledForDate(task, dateStr, workweekDays)`:
  - Checks `dateStr >= task.activeFrom` and (if soft-deleted) `dateStr < deletedDateStr`.
  - Evaluates `daily`, `weekdays` (using `household.workweekDays`), `days_of_week`, and `one_time`.

#### [NEW] `src/domain/taskVisibility.ts`
- `buildKidDayView({ kidUid, dateStr, categories, tasks, completions, workweekDays })`:
  - Separates **Personal** tasks (`category.assignedKidId === kidUid`) and **General** tasks (`category.assignedKidId === null`).
  - Filters completed general tasks out of the active to-do list into `completedToday`, attaching `canUndo` (`completedByUid === currentUser.uid || currentUser.role === 'home_manager'`).

#### [NEW] `src/domain/celebration.ts`
- `isCelebrationUnlocked({ personalTasks, generalTasks, completions, kidUid })`:
  - Returns `true` when `totalScheduled > 0`, all personal tasks for `kidUid` are completed, AND (`kidCompletedGeneralCount >= 1` OR `scheduledGeneralTasks.length === 0` OR `uncompletedGeneralTasks.length === 0`).

#### [NEW] `src/domain/analytics.ts`
- Pure objective metrics calculator:
  - `computeKidStats(kidUid, dateRange, categories, tasks, completions, workweekDays)` → `{ personalScheduled, personalCompleted, personalRatePct, generalCompletedCount, dailyBreakdown }`.
  - `computeFamilyDaySnapshot(dateStr, kids, categories, tasks, completions, workweekDays)` → powers both `/dashboard` and `/history`.

---

### Component 3: Firebase Data Layer & Localization Engine

#### [NEW] `src/lib/firebase.ts`
- Initializes Firebase App, Auth (`browserLocalPersistence`), and Firestore (`initializeFirestore` with `persistentLocalCache({ tabManager: persistentMultipleTabManager() })`).
- Automatically connects to Auth & Firestore emulators when `import.meta.env.VITE_USE_EMULATORS === 'true'`.

#### [NEW] `src/services/`
- `authService.ts`: Google Sign-In (`signInWithPopup` with mobile-safe fallback), sign-out, auth state + `users/{uid}` & `systemAdmins/{email}` real-time subscription.
- `householdService.ts`: Household CRUD, workweek configuration, soft-delete/restore, audit log writer helper (`writeAuditLog`).
- `inviteService.ts`: High-entropy token generation, invite listing/revocation, atomic batched invite redemption (`acceptInvite`), WhatsApp & clipboard share URL builder.
- `taskService.ts`: Category CRUD, TaskTemplate CRUD, transactional `completeTask` / `undoTask` (prevents general-task race conditions), manager retroactive toggle for past dates, and `addTaskComment`.
- `translationService.ts`: Reads/updates `translations/{langCode}` for the System Admin Localization CMS.

#### [NEW] `src/i18n/`
- `defaults/en.ts` & `defaults/he.ts`: Complete built-in English & Hebrew translation dictionaries covering every screen, button, empty state, error, and celebration message.
- `I18nContext.tsx`: Merges bundled defaults with live Firestore `translations` overrides, syncs `<html dir>` and `<html lang>`, persists guest preference in `localStorage` and authenticated preference in `users/{uid}.preferredLang`.

#### [NEW] `src/assets/avatars/avatars.tsx`
- 16 bundled flat-color SVG avatars (animals, space, nature, friendly icons) with deterministic default assignment on account creation.

---

### Component 4: Application UI & Role-Based Views

#### [NEW] `src/components/layout/`
- `AppShell.tsx`: Responsive navigation shell—top bar with KiddoDo logo, active role/language indicator, and bottom tab bar on mobile (`Today`, `Family`, `History`, plus `Manage` for Home Managers and `Admin` for System Admins).
- `ProtectedRoute.tsx`: Guards routes by auth state, household membership, `home_manager` role, and `isSystemAdmin`.

#### [NEW] `src/pages/LoginPage.tsx` & `src/pages/InvitePage.tsx`
- Branded welcome & Google Sign-In screen with instant EN/עברית toggle and PWA install tip.
- Invite redemption flow: signs in with Google, displays target household & role, lets the user confirm their first name & choose an avatar, and atomically joins the household.

#### [NEW] `src/pages/TodayPage.tsx` (Primary Kid View)
- Personalized header with avatar, date, and objective progress summary (`3 of 5 personal • 1 family`).
- Celebratory *"All done for today! Great job!"* banner when unlocked.
- Large color-coded task tiles (grouped by **My Tasks** and **Family Tasks**) with single-tap **Mark as Done** button, category badge, and comment counter.
- Expandable **Completed Today** section showing who finished each general task + **Undo** button (where permitted).
- Inline/drawer **TaskCommentsSheet** for reading and posting household comments.

#### [NEW] `src/pages/FamilyDashboardPage.tsx` (Single-Screen Overview)
- Real-time live board showing every kid's card (avatar, personal tasks done/remaining, general tasks done today, compact task chips) alongside the shared **Family Tasks** column—designed to fit cleanly on a single tablet/desktop screen or quick mobile glance.

#### [NEW] `src/pages/HistoryReportsPage.tsx`
- **Day-by-Day Tab:** Date picker + Prev/Next day navigation showing scheduled tasks, completion status, who completed each, and that day's comments. Home Managers get an inline **Mark Done / Undo** control to fix past dates.
- **Weekly & Monthly Stats Tab:** Clean objective progress cards and per-kid breakdown tables/bars (personal completion %, general tasks completed, 7-day / 30-day dot matrix—no gamification).

#### [NEW] `src/pages/ManageHouseholdPage.tsx` (Home Manager Console)
- **Tasks Tab:** Create/edit/soft-delete tasks with category picker and recurrence builder (`Daily`, `Weekdays`, `Specific Days`, `One-Time Date`).
- **Categories Tab:** Create/edit/soft-delete categories with 8-color swatch picker, icon picker, and **General vs. Specific Kid** assignment.
- **Family & Invites Tab:** View all household members, edit kid names/avatars, generate shareable invite links (Home Manager or Kid) with **Copy Link** and **Share via WhatsApp**, and revoke pending invites.
- **Settings, Trash & Audit Tab:** Edit household name, default language, **Workweek Days** checkboxes (e.g., Sun–Thu vs. Mon–Fri), restore or permanently purge soft-deleted items, and browse the household Audit Log.

#### [NEW] `src/pages/SystemAdminPage.tsx` (System Admin Console)
- **Households Tab:** Create new households, view all households, generate initial Home Manager invite link (including self-joining your own family!).
- **Localization CMS Tab:** Enable/add languages (code, display name, LTR/RTL direction), search & edit any translation key live, see fallback vs. overridden values, and reset individual keys to default.

#### [NEW] `src/pages/ProfilePage.tsx`
- Change own avatar, preferred language, view current roles/household, offline sync indicator, PWA install instructions, and Sign Out.

---

### Component 5: Local Emulator Seed & Cloud Delivery Docs

#### [NEW] `scripts/seed-emulator.mjs`
- Populates the local Auth + Firestore Emulators with:
  - 1 dual-role **System Admin + Home Manager** (`parent1@kiddodo.local`)
  - 1 second **Home Manager** (`parent2@kiddodo.local`)
  - 2 **Kids** (`daniel@kiddodo.local`, `maya@kiddodo.local`)
  - 2 **General** categories + 2 **Personal** (1-kid) categories
  - Mix of `daily`, `weekdays`, `days_of_week`, and `one_time` tasks
  - 7 days of historical completions and shared comments so `/today`, `/dashboard`, and `/history` are immediately rich for local testing.

#### [NEW] `documentation/DEPLOYMENT.md`
- Step-by-step guide for:
  1. Running locally with Firebase Emulators + seed script.
  2. Creating/linking your Google Cloud Project to Firebase (**Spark $0/month** plan—no billing card needed).
  3. Enabling **Google Sign-In** in Firebase Auth & creating Cloud Firestore (recommended region: `me-west1` Tel Aviv or `eur3`).
  4. Creating the first `systemAdmins/{your-email}` document in Firebase Console.
  5. Deploying rules, indexes, and PWA (`npx firebase deploy`).
  6. Attaching your **custom domain** in Firebase Hosting (TXT/A DNS records, automatic SSL provisioning, and adding your custom domain to Firebase Auth → Authorized Domains).

---

## Implementation Phases

1. **Phase 1 — Foundation & Tooling:** Scaffold Vite + React + TypeScript + Tailwind + PWA icons/manifest + Firebase Emulator config + `firestore.rules` + `firestore.indexes.json`.
2. **Phase 2 — Domain Engine & Automated Tests:** Implement `src/domain/*` and comprehensive Vitest unit tests + `@firebase/rules-unit-testing` Security Rules tests.
3. **Phase 3 — Firebase Services, i18n & Avatars:** Implement Auth, Firestore persistence, atomic invite redemption, transactional completions, bundled `en`/`he` translations + live CMS loader, and SVG avatar pack.
4. **Phase 4 — Kid & Family UX:** Build `LoginPage`, `InvitePage`, `AppShell`, `TodayPage` (with comments & celebration), `FamilyDashboardPage`, and `HistoryReportsPage` (day-by-day + weekly/monthly stats).
5. **Phase 5 — Manager & System Admin Consoles:** Build `ManageHouseholdPage` (tasks, categories, invites, workweek settings, trash/restore, audit log), `SystemAdminPage` (households + Localization CMS), and `ProfilePage`.
6. **Phase 6 — Local Verification & Deployment Guide:** Build `scripts/seed-emulator.mjs`, write `documentation/DEPLOYMENT.md`, run full automated tests + manual multi-role walkthrough in local emulators (EN LTR + HE RTL + mobile PWA viewport + offline mode).

---

## Verification Plan

### Automated Tests
1. **Domain Unit Tests (`npm run test`):**
   - `recurrence.test.ts`: `daily`, `weekdays` with Sun–Thu vs. Mon–Fri household configs, `days_of_week`, `one_time`, `activeFrom` boundary, and `deletedAt` boundary.
   - `taskVisibility.test.ts`: General task hides from active list for Kid B once Kid A completes it; Kid B cannot undo Kid A's completion; Home Manager can undo; 1-kid category visible only to that kid.
   - `celebration.test.ts`: Personal incomplete → false; personal complete + 0 general done (when general available) → false; personal complete + 1 general done by kid → true; 0 general scheduled → true; all general done by sibling → true.
   - `analytics.test.ts`: Objective weekly/monthly % calculation, zero gamification fields, retroactive manager completions reflected accurately.
2. **Firestore Security Rules Tests (`npm run test:rules`):**
   - Unauthenticated read/write denied on all collections.
   - Cross-household read/write strictly denied.
   - Dual-role `systemAdmin` + `home_manager` can manage translations/households AND manage own household.
   - Kid cannot edit categories/tasks, cannot self-promote role, cannot complete/undo past dates, cannot undo another kid's general completion, and can only update own `preferredLang`/`avatarId`.
   - Home Manager can toggle completions for past dates and manage household invites/categories/tasks.
   - Atomic invite redemption rejects expired, revoked, already-accepted, or mismatched-role/household invites.
   - Audit logs reject `update` and `delete` for all roles.
3. **Static & Build Checks:**
   - `npm run typecheck` (`tsc --noEmit`) passes with 0 errors.
   - `npm run build` produces a valid production bundle + PWA service worker & `manifest.webmanifest`.

### Manual Verification (Local Emulator Suite)
1. Start emulators (`npm run emulators`), run `npm run seed`, and start app (`npm run dev`).
2. **Auth & Dual-Role Flow:** Sign in as dual-role System Admin + Parent; verify both `/admin` and `/manage` tabs are accessible. Create a new household or invite link, open it in an incognito window, sign in as a new kid, pick avatar, and confirm automatic household linking.
3. **Kid Daily Flow & Real-Time Sync:** Open Kid 1 and Kid 2 side-by-side:
   - Kid 1 completes a General task → verify it immediately leaves Kid 2's active list, appears under Completed Today attributed to Kid 1, and Kid 2 has no Undo button while Kid 1 and Parent do.
   - Kid 1 completes all personal tasks + 1 general task → verify *"All done for today! Great job!"* banner appears.
   - Post a comment as Kid 1 → verify instant visibility for Kid 2 and Parent.
4. **History & Retroactive Fix:** Open `/history`, navigate to yesterday, verify Kid sees read-only history while Home Manager can toggle a missed task and see weekly stats update.
5. **Bilingual LTR/RTL & Localization CMS:** Switch to Hebrew (`he`) → verify full RTL mirroring (`dir="rtl"`). Edit a UI string in System Admin → verify live update across screens.
6. **Offline PWA Test:** Toggle browser DevTools **Offline**, mark a task complete, reload the page, verify cached UI + pending task state persists, then go back **Online** and confirm automatic sync to Firestore Emulator.
