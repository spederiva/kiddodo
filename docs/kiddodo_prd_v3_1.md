# KiddoDo — Product & Technical Specification (PRD v3.1)

## 1. Executive Summary
* **Product Name:** KiddoDo
* **Document Version:** 3.1
* **Primary Languages:** English (`en`, LTR) and Hebrew (`he`, RTL) at launch, expandable via a built-in localization engine.
* **Product Vision:** KiddoDo is a family-centric task management web application designed to help parents organize daily household routines and empower children to take ownership of their responsibilities. Built with a simple, mobile-first, child-friendly interface, KiddoDo lets adults create and categorize daily tasks while children view their tasks for the day, mark them as done, and write shared comments visible to the entire household.

---

## 2. Technical Architecture & Data Storage ($0/Month Serverless Stack)
Deliver KiddoDo as an installable **Progressive Web App (PWA)** running permanently on the **$0/month Firebase Spark Plan** (up to ~15 users per household) with zero custom backend servers or paid Cloud Functions:

1. **Frontend & PWA Delivery (`Firebase Hosting`):**
   * Build with **React + TypeScript + Vite + Tailwind CSS**.
   * Static web assets (HTML, JavaScript, CSS, built-in SVG/icon avatars, and Service Worker) are stored and served globally via **Firebase Hosting** (free Spark quota: 10 GB storage, 360 MB/day transfer).
   * Configure `manifest.json` (`"display": "standalone"`) and a Service Worker (`vite-plugin-pwa` / Workbox) so family members can tap **"Add to Home Screen"** on iOS Safari and Android Chrome for a full-screen app icon, offline UI caching, and instant updates on deploy.
2. **Where & How Data Is Stored (`Cloud Firestore` + Local IndexedDB Cache):**
   * **Cloud Storage (`Cloud Firestore`):** All structured application data—including households, user profiles, invitation links, categories, task templates, daily task completions, task comments, UI translations, and audit logs—is stored in **Cloud Firestore**, Google Cloud's serverless NoSQL document database (free Spark quota: 1 GiB storage, 50,000 reads/day, 20,000 writes/day).
   * **Media & Avatars:** Built-in SVG/icon avatars are bundled in the frontend rather than user-uploaded media files, keeping cloud storage usage minimal and avoiding paid Cloud Storage buckets.
   * **Offline Device Cache (`IndexedDB`):** Enable Firestore local persistence (`persistentLocalCache`) on user devices so active household data is cached locally in the browser's IndexedDB. Users can view and complete tasks even with weak or offline connectivity, and changes sync automatically to Cloud Firestore once back online.
   * **Serverless Logic & Security:** All application logic runs in the frontend PWA, while multi-tenant (`householdId`) isolation and role-based permissions are enforced server-side by **Firestore Security Rules**—eliminating the need to deploy or maintain backend servers or Cloud Functions.
3. **On-Read Daily Task Generation (No Scheduled Cron Jobs):**
   * Do not create scheduled background jobs. Store recurrence rules on task templates and record task completions by date (`YYYY-MM-DD`) so today's active checklist is computed dynamically when the client reads the data.
4. **Database Schema:**
   * The exact Firestore collection and document schema is intentionally omitted from this PRD and will be finalized collaboratively during the **Architecture Design** phase.

---

## 3. User Roles, Onboarding & Authentication

### 3.1 User Personas & Single-Household Tenant Model
* **Single-Household Model:** Each family operates within an isolated `Household` entity (`householdID`). A kid belongs strictly to one household.
* **System Administrators (Platform Ops):** Internal administrators responsible for onboarding new households, inviting initial Home Managers, and managing multi-language localization strings.
* **Home Managers (Parents / Guardians):** Adults responsible for structuring the household, inviting additional Home Managers and kids to the household entity, defining task categories, assigning tasks, and monitoring family progress.
* **Kids:** Primary daily users who log in to view their tasks for the day, mark tasks as completed, post shared comments, and view statistics.

### 3.2 Onboarding & Invitation Flow
1. **Household Creation:** A **System Admin** creates a new Household and invites the primary **Home Manager** via email/link.
2. **Household Setup & Invites:** The Home Manager sets up the household name, invites additional adults (**Home Managers**), and sends invitation links to their children.
3. **Account Linking:** When an invited adult or child opens their invitation link and signs in with their Google account, their user profile is automatically created under that `householdID` with minimal PII (Username / First Name and Role) and selectable/default random avatars.

### 3.3 Authentication & Session Management
* **Google Sign-In Only:** All users across all roles (System Admins, Home Managers, and Kids) authenticate exclusively using their **Google Account** via Firebase Authentication.
* **Persistent Sessions for All Users:** Configure persistent local sessions (`browserLocalPersistence`) for **all users** across their devices so family members stay signed in without needing to re-authenticate repeatedly.

### 3.4 Role-Based Access Control (RBAC)

| Feature / Permission | System Admin | Home Manager | Kid |
| :--- | :---: | :---: | :---: |
| Create Households & Invite First Manager | ✅ | ❌ | ❌ |
| Manage Languages & UI Translations | ✅ | ❌ | ❌ |
| Invite Additional Home Managers | ❌ | ✅ | ❌ |
| Invite Kid Accounts | ❌ | ✅ | ❌ |
| Manage Kid Accounts | ❌ | ✅ | ❌ |
| Create / Edit / Delete Categories | ❌ | ✅ | ❌ |
| Create / Assign / Edit Tasks | ❌ | ✅ | ❌ |
| Mark Tasks as Completed & Undo | ❌ | ✅ | ✅ |
| Write & View Shared Task Comments | ❌ | ✅ | ✅ |
| View Family Single-Screen Dashboard | ❌ | ✅ | ✅ |
| View Analytics & Weekly Reports | ❌ | ✅ | ✅ |

---

## 4. Task Management

### 4.1 Categories
* **Custom & Editable:** Home Managers can create, edit, and organize categories tailored to their family (e.g., *Household Chores, Homework & Study, Personal Care, Fun Activities*).
* **Color-Coded:** Every category is assigned a distinct, kid-friendly color (`Blue`, `Green`, `Orange`, `Pink`, `Purple`, `Red`, `Teal`, `Yellow`) for immediate visual recognition.
* **Category Assignment & Visibility:** Categories can be assigned to specific kids (for example, *"Daniel's Homework"*), making those categories visible only to the assigned kid(s). Assigning a category to a specific kid is optional; unassigned **General** categories are visible to all kids in the household.

### 4.2 Task Structure & Recurrence
Each task supports the following attributes:
* **Title & Description:** Clear instructions (keeping titles short for early readers).
* **Category:** Linked to a color-coded household category.
* **Scheduling & Recurrence:** Recurrence rules (`Daily`, `Weekdays`, `Weekly`, `Custom`).

### 4.3 Task Completion, Undo & Shared Comments
* **One-Tap Completion:** Kids tap **Mark as Done** to complete a task immediately without waiting in an approval bottleneck.
* **General Task Behavior:** Once a general (shared) task is marked as done, it disappears from the active task list for other kids.
* **Undo Action:** Kids can tap **Undo** to revert a task completion if they tapped by mistake.
* **Shared Task Comments:** Children and Home Managers can write comments on tasks so everyone in the household can see them.

---

## 5. User Experience (UX) & Dashboards

### 5.1 Kid Interface
* **Post-Login "Today" View:** Upon logging in, kids go straight to the tasks they need to do for today (daily, weekly, etc.), including all general tasks and tasks from categories assigned to them.
* **Child-Friendly Design:** Large, color-coded task tiles, clear iconography, minimal text, and single-action completion buttons.
* **Celebratory Feedback:** Display a visual confirmation (*"All done for today! Great job!"*) when a kid finishes all of their daily (personal) tasks and at least **1 general task** has been completed.
* **Statistics & Reports:** Kids can view their task completion statistics and weekly reports (strictly objective progress metrics—no points, badges, or gamification).

### 5.2 Family Single-Screen Dashboard
* **Single-Screen Overview:** A clean, real-time dashboard summarizing all kids in the household and their tasks for the day, providing instant visibility into family progress for both Home Managers and Kids.

### 5.3 UI and design
* Use the skill Taste-Skill to create the UI
* See documentation at: https://www.tasteskill.dev/docs https://www.tasteskill.dev/guide https://github.com/Leonxlnx/taste-skill/tree/main 

---

## 6. Firestore Security Rules Requirements

* Deny all unauthenticated reads/writes by default.
* Allow system_admin full access to households, translations, and initial manager invites.
* Restrict all other reads/writes to documents where request.auth belongs to the matching householdId in users/{request.auth.uid}. 
* Allow home_manager full read/write on their household's categories, taskTemplates, invites, holidays, and users. 
* Allow kid to read their household's categories and taskTemplates, create/update taskCompletions for today's date, create taskComments, and update only their own currentMood / preferredLang / avatarId. 

---

## 7. Localization, Accessibility & Platform Requirements

* **Dynamic Multi-Language CMS:** Built-in localization engine allowing System Admins to add languages and edit every UI string/phrase directly from the admin panel (starting with English and Hebrew).
* **Full Bi-Directional UI (LTR & RTL):** Native support for both Left-to-Right (English) and Right-to-Left (Hebrew) layouts, automatically mirroring navigation, icons, and alignment (using CSS logical properties such as `ms-*`, `me-*`, `ps-*`, `pe-*`, `text-start`, and `text-end`).
* **Responsive Cross-Device Web App:** Optimized for mobile phones, tablets, and desktop browsers, installable as a PWA on mobile home screens.
* **Data Retention & Auditability:**
  * **Full Audit Log:** Tracks task creation, edits, completions, undos, comments, and role changes.
  * **Soft-Delete Policy:** Deleted users, categories, and tasks are soft-deleted with a 30–90 day recovery window before permanent anonymization/purging.

---

## 8. Test and Delivery
  * Make a environment to test it locally before deliver it to the cloud
  * The application will be delivered to Google Cloud. 
  * I'll create a Google Cloud project
  * I also have a domain to attack the application
  * I'll test the app locally before deliver it