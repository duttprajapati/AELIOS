# AELIOS Free Deployment & Setup Guide

Everything runs on **100% free tiers** (no credit card required for Supabase, Cloudflare Pages / Vercel, or GitHub Actions).

---

## 1. Local Development (PC)

Install **Node.js LTS** (https://nodejs.org) and optionally **Git** (https://git-scm.com), then run:

```powershell
cd d:\AELIOS
npm install
npm run dev
```

Open `http://localhost:5173`. Without `.env`, the app runs in **Local Demo Mode** so you can immediately test:
- `ADMIN1` / `admin123`, `ADMIN2` / `admin123`
- `EMP001` / `emp123`, `EMP002` / `emp123`
- Settings → **Simulate Offline** to test the offline upload queue & safe logout warning.

---

## 2. Free Cloud Backend (Supabase — 500 MB DB + 1 GB Storage, No Card)

1. Create a free account & project at https://supabase.com.
2. Open **SQL Editor → New Query**, paste the full contents of [`supabase/schema.sql`](./supabase/schema.sql), and click **Run**.
3. Create your **first admin** manually in **Authentication → Users → Add User**:
   - Email: `admin1@aelios.local` (pattern is `<lowercase_login_id>@aelios.local`)
   - Password: choose a strong password
   - Check **Auto Confirm User**
   - Copy the created user's **UUID**, then run in SQL Editor:
     ```sql
     insert into public.profiles (id, login_id, display_name, role, active)
     values ('PASTE-USER-UUID-HERE', 'ADMIN1', 'Main Admin', 'admin', true);
     ```
4. Deploy the **`manage-users` Edge Function** so admins can add, disable, and reset passwords inside the app:
   ```powershell
   npx supabase login
   npx supabase link --project-ref YOUR_PROJECT_REF
   npx supabase functions deploy manage-users
   ```
5. Copy **Project URL** and **anon public key** from **Settings → API** into a `.env` file at `d:\AELIOS\.env`:
   ```env
   VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
   VITE_SUPABASE_ANON_KEY=YOUR_ANON_KEY
   VITE_CLOUD_QUOTA_MB=1024
   ```
   *(Tip: Supabase pauses free projects after 7 days of zero activity — opening the app once a week keeps it awake!)*

---

## 3. Deploy the Free iOS Web App / PWA (No Apple \$99 Fee!)

1. Push `d:\AELIOS` to a free GitHub repository.
2. Connect the repo to **Cloudflare Pages** or **Vercel** (free tier).
3. Add environment variables (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_CLOUD_QUOTA_MB=1024`).
4. Build command: `npm run build` | Output directory: `dist`.
5. **On every iPhone**: Open the deployed `https://...` link in **Safari** → tap **Share** → **Add to Home Screen**.

---

## 4. Build the Native Android `.apk` (Free via GitHub Actions — No Android Studio Needed!)

1. In your GitHub repo, go to **Settings → Secrets and variables → Actions** and add:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
2. Push to `main` (or trigger **Actions → Build Android APK → Run workflow**).
3. Download **`aelios-android-apk`** from the workflow run artifacts and install `app-debug.apk` directly on all Android phones.

### Optional: Native Fingerprint / Face ID on Android
To enable native biometric unlock inside the APK, run once before syncing Android:
```powershell
npm install @capgo/capacitor-native-biometric
npx cap sync android
```
The app automatically detects the plugin and unlocks the **Enable Fingerprint / Face ID** toggle in **Settings → Admin App Lock**.
