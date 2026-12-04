# KiddoDo

**KiddoDo** is a family-centric daily task management Progressive Web App (PWA) designed to help parents organize household routines and empower kids to take ownership of their daily responsibilities.

Built to run permanently on the **$0/month Firebase Spark Plan** (Firebase Hosting, Google Sign-In Authentication, and Cloud Firestore with zero custom backend servers or Cloud Functions), KiddoDo works offline-first and supports both **English (`en`, LTR)** and **Hebrew (`he`, RTL)**.

---

## Features

- **Kid-Friendly Today View (`/today`)**: Kids land directly on today's active checklist—combining personal tasks and shared **General** household tasks—with large color-coded cards, one-tap **Mark as Done**, **Undo**, shared task comments, and celebratory feedback when all personal tasks and at least one general task are completed.
- **Family Single-Screen Dashboard (`/dashboard`)**: Real-time overview of every child in the household and their daily progress.
- **History & Reports (`/history`)**: Objective completion history and weekly progress reports (intentionally free of points, badges, or gamification).
- **Household Management (`/manage`, Home Managers only)**:
  - **Tasks**: Create tasks with `Daily`, `Weekdays`, `Weekly`, `Custom`, or one-time schedules.
  - **Categories**: Color-coded (`teal`, `blue`, `green`, `orange`, `pink`, `purple`, `red`, `yellow`) with icons; assign to a specific child or leave as **General** for all kids.
  - **Family & Invites**: Generate role-based invite links (`home_manager` or `kid`) with one-click copy or WhatsApp sharing, edit member names/avatars, and soft-delete or restore members.
  - **Settings & Auditability**: Configure household name, default language, timezone, and workweek preset (`Sun–Thu` or `Mon–Fri`), plus view the household audit log and recycle bin for soft-deleted items.
- **System Admin Panel (`/admin`)**: Create new households, generate initial Home Manager invites (or join as a manager), and edit UI strings or add new languages in the built-in Localization CMS.
- **Offline-First Installable PWA**: Uses `vite-plugin-pwa` (Workbox) and Firestore's IndexedDB `persistentLocalCache` so family members can install KiddoDo to their home screen on iOS/Android and check off tasks even with weak or offline connectivity.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 6, Tailwind CSS v4, React Router v7, Lucide Icons
- **PWA**: `vite-plugin-pwa` (standalone display, auto-update service worker)
- **Backend / BaaS**: Firebase v11 (Firebase Authentication with Google Sign-In, Cloud Firestore, Firestore Security Rules, Firebase Hosting)
- **Testing**: Vitest, Testing Library, `@firebase/rules-unit-testing`

---

## How to Use KiddoDo

### 1. System Admin (Initial Setup)
1. Sign in with the Google account registered in Firestore's `systemAdmins` collection.
2. Open **Admin (`/admin`)** and create a household (name, default language, timezone, and workweek).
3. Invite the first **Home Manager** via the generated invite link, or click **Join my household as manager** on the household card to manage your own family.
4. Optionally customize or add UI translations under the **Translations** tab.

### 2. Home Managers (Parents / Guardians)
1. Open **Manage (`/manage`) → Categories** to create General categories (shared by all kids) and kid-specific categories.
2. Open **Manage → Family & Invites** to create invite links for another parent (`Home Manager`) or your children (`Kid`), and share them via **Copy** or **WhatsApp**.
3. Open **Manage → Tasks** to add daily, weekday, weekly, custom-day, or one-time tasks.
4. Monitor daily progress on the **Family (`/dashboard`)** view and review trends in **History (`/history`)**.

### 3. Kids
1. Open the invite link sent by a parent and sign in with a Google account (sessions stay signed in across visits).
2. View today's tasks on **Today (`/today`)**, tap **Mark as Done** when finished, or **Undo** if tapped by mistake. Note: once a shared **General** task is completed by one child, it is marked done for the household.
3. Leave comments on tasks for the whole family to see, and customize your avatar or preferred language on **Profile (`/profile`)**.

### 4. Installing as a Mobile App (PWA)
- **iOS (Safari)**: Open the app URL, tap the **Share** button, and select **Add to Home Screen**.
- **Android (Chrome)**: Open the app URL and tap **Install app** (or **Add to Home screen** from the browser menu).

---

## Installation & Local Development

### Prerequisites
- **Node.js 22+** (`node -v`)
- **Java 17+** (`java -version`) — required to run the local Firebase Firestore Emulator

### Setup
1. Clone the repository and install dependencies:
   ```bash
   git clone https://github.com/spederiva/kiddodo.git
   cd kiddodo
   npm install
   ```
2. (Optional) Copy `.env.example` to `.env.local` if you want to customize local environment variables. By default, `npm run dev:local` sets `VITE_USE_EMULATORS=true` automatically.

### Running Locally with Firebase Emulators
Open three terminals (or run the emulators in the background):

1. **Start the Firebase Emulator Suite** (Auth on `9099`, Firestore on `8080`, Hosting on `5055`, Emulator UI on `4000`):
   ```bash
   npm run emulators
   ```
2. **Seed sample family data** into the emulators:
   ```bash
   npm run seed
   ```
3. **Start the Vite dev server**:
   ```bash
   npm run dev:local
   ```
4. Open `http://localhost:5173`, click **Continue with Google**, and sign in with any of the seeded emulator accounts:
   - `parent1@kiddodo.local` — System Admin + Home Manager
   - `parent2@kiddodo.local` — Home Manager
   - `daniel@kiddodo.local` — Kid
   - `maya@kiddodo.local` — Kid

### Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Vite dev server (uses `.env` / cloud config) |
| `npm run dev:local` | Start Vite dev server connected to local Firebase Emulators |
| `npm run emulators` | Start Firebase Auth, Firestore, Hosting & UI emulators (`demo-kiddodo`) |
| `npm run seed` | Seed the running emulators with sample household, users, categories & tasks |
| `npm run test` | Run Vitest unit tests in `src/` |
| `npm run test:rules` | Run Firestore Security Rules tests inside the Firestore Emulator |
| `npm run typecheck` | Run TypeScript type checking (`tsc -b`) |
| `npm run build` | Type-check and build the production PWA bundle to `dist/` |
| `npm run preview` | Preview the production build locally |

---

## Deployment (Firebase Spark $0/month)

For full instructions on creating a Firebase project, bootstrapping your first `systemAdmins` document, configuring `.env.production`, deploying with `npx firebase deploy`, and attaching a custom domain, see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

---

## Project Structure

```text
kiddodo/
├── docs/                   # PRD, plans (docs/plans/), and Firebase Spark deployment guide
├── public/                 # Static assets, brand images, and PWA icons
├── scripts/                # Emulator seed script (seed-emulator.mjs)
├── src/
│   ├── assets/             # Built-in SVG/icon avatars
│   ├── components/         # Shared UI and layout components (AppShell, Modal, etc.)
│   ├── contexts/           # AuthContext and HouseholdContext providers
│   ├── domain/             # Pure domain logic (recurrence, visibility, celebration, analytics)
│   ├── i18n/               # Dynamic localization context and default en/he strings
│   ├── lib/                # Firebase initialization and category color/icon helpers
│   ├── pages/              # Route pages (Today, FamilyDashboard, History, Manage, Admin, Profile, Invite, Login)
│   ├── services/           # Firestore/Auth service modules
│   └── types/              # TypeScript data models
├── tests/rules/            # Firestore Security Rules test suite
├── firebase.json           # Hosting, Firestore rules/indexes, and emulator config
├── firestore.rules         # Multi-tenant household & RBAC security rules
└── vite.config.ts          # Vite + Tailwind + VitePWA configuration
```
