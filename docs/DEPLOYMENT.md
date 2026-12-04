# KiddoDo — Local Testing & Google Cloud / Firebase Spark Deployment Guide

KiddoDo runs permanently on the **$0/month Firebase Spark Plan** (Firebase Hosting, Firebase Authentication, and Cloud Firestore — zero Cloud Functions, zero Cloud Storage buckets, zero custom backend servers).

---

## 1. Local Development & Emulator Testing

### Prerequisites
- **Node.js 22+** (`node -v`)
- **Java 17+** (`java -version`) for the local Firestore Emulator

### Run Locally
1. Install dependencies (already done if `node_modules` exists):
   ```bash
   npm install
   ```
2. Start the Firebase Emulator Suite (Auth, Firestore, Emulator UI on port `4000`):
   ```bash
   npm run emulators
   ```
3. In a second terminal, seed the emulators with sample family data:
   ```bash
   npm run seed
   ```
4. In a third terminal (or same after seeding), start the Vite PWA dev server:
   ```bash
   npm run dev:local
   ```
5. Open `http://localhost:5173`. Click **Continue with Google** and pick or add any seeded account in the Auth Emulator popup:
   - `parent1@kiddodo.local` — Dual-role **System Admin + Home Manager**
   - `parent2@kiddodo.local` — **Home Manager**
   - `daniel@kiddodo.local` — **Kid**
   - `maya@kiddodo.local` — **Kid**

### Automated Test Suites
- Pure domain logic tests (recurrence, visibility, celebration, analytics):
  ```bash
  npm run test
  ```
- Firestore Security Rules tests (runs automatically inside the Firestore Emulator):
  ```bash
  npm run test:rules
  ```
- TypeScript check & production PWA build:
  ```bash
  npm run typecheck && npm run build
  ```

---

## 2. Creating Your Google Cloud & Firebase Project ($0 Spark Plan)

1. Go to the [Google Cloud Console](https://console.cloud.google.com/) and create a new project (e.g., `kiddodo-family`), **or** create it directly in the [Firebase Console](https://console.firebase.google.com/).
2. Keep the project on the **Spark Plan ($0/month)** — do not upgrade to Blaze unless you choose to later.
3. In Firebase Console:
   - **Authentication → Get started → Sign-in method:** Enable **Google** provider and set a support email.
   - **Firestore Database → Create database:** Choose **Production mode** and select a nearby region (e.g., `me-west1` Tel Aviv or `eur3` Europe).
   - **Project Settings → Your apps → Add Web App (`</>`):** Copy the `firebaseConfig` keys (`apiKey`, `authDomain`, `projectId`, `appId`).

---

## 3. Bootstrap the First System Administrator

Because KiddoDo uses zero Cloud Functions, your Google email is authorized as the initial **System Administrator** with a single document in Firestore:

1. Open **Firebase Console → Firestore Database → Start collection**.
2. Collection ID: `systemAdmins`
3. Document ID: **your exact Google email in lowercase** (e.g., `you@gmail.com`)
4. Fields:
   - `email` (string): `you@gmail.com`
   - `createdAt` (number): `1733200000000`

---

## 4. Deploy to Firebase Hosting & Firestore (`kiddodo-app`)

1. `.firebaserc` is already configured with `"default": "kiddodo-app"`.
2. Create `.env.production` with your Web App config from Firebase Console (`kiddodo-app` → Project Settings → Your apps):
   ```env
   VITE_USE_EMULATORS=false
   VITE_FIREBASE_API_KEY=your-api-key
   VITE_FIREBASE_AUTH_DOMAIN=kiddodo-app.firebaseapp.com
   VITE_FIREBASE_PROJECT_ID=kiddodo-app
   VITE_FIREBASE_APP_ID=your-app-id
   ```
3. Log in to Firebase CLI, build, and deploy:
   ```bash
   npx firebase login
   npm run build
   npx firebase deploy
   ```
   This deploys `dist/` to Firebase Hosting, `firestore.rules`, and `firestore.indexes.json` using only Spark ($0/month) resources.

---

## 5. Attach Your Custom Domain

1. In **Firebase Console → Hosting → Add custom domain**, enter your domain (e.g., `tasks.yourdomain.com`).
2. Add the **TXT** verification record and **A / CNAME** records shown by Firebase in your DNS provider.
3. Wait for Firebase Hosting to automatically provision a free **SSL certificate** (usually 15–60 minutes after DNS propagation).
4. **Crucial step for Google Sign-In:** Go to **Firebase Console → Authentication → Settings → Authorized domains → Add domain** and add your custom domain (`tasks.yourdomain.com`) so Google Sign-In works seamlessly on your domain.

---

## 6. Post-Deploy First-Time Family Setup

1. Open `https://tasks.yourdomain.com` and sign in with your System Admin Google account (`you@gmail.com`).
2. In **Admin → Households**, create your family household (choose default language `en` or `he` and your workweek preset `Sun–Thu` or `Mon–Fri`).
3. Click **Join my household as manager** right on that household card to link your same Google account as a **Home Manager** for your family.
4. Go to **Manage → Categories** to add General and 1-Kid categories, **Manage → Family & invites** to send invite links (Copy or WhatsApp) to your spouse and kids, and **Manage → Tasks** to add your family's daily tasks!
