# AELIOS — Team Messaging (Native Android + iOS PWA, 100% Free)

Single-codebase **React + TypeScript + Vite + Tailwind + Capacitor** app designed to stay **\$0/month** on both Android and iOS.

## What's Built

- **ID + Password Login** (admins manage employee & admin accounts inside the app — add, disable/enable, reset passwords).
- **Shared Group Chat** (employees + admins together) with **reply threading**, **text-only messages**, and **multiple attachments per message** (photos, videos, PDFs — strict **10 MB per file**).
- **Employee Blank-Slate Session Rule**:
  - Closing/killing the app **keeps** the active session open.
  - Tapping **Logout** clears all messages from view (enforced both locally and server-side by Postgres RLS via `employee_sessions.session_started_at`). Next login starts completely blank.
- **Offline Upload Queue & Safe Logout Guard**:
  - Messages/files sent on weak signal queue safely in IndexedDB and auto-upload when online.
  - Employees see **`Sent ✓`** during their active session.
  - Tapping Logout while uploads are queued/running shows a clear warning modal.
- **Permanent Admin Device Archive**:
  - Admin devices auto-download files locally (native **Capacitor Filesystem** on Android, **IndexedDB** on iOS/Web PWA).
  - Logging out as an admin does **not** delete local archive data — logging back in shows the full shared history immediately (even offline).
- **Admin Download Tracker & `Confirm & Free Cloud Space`**:
  - Tracks which active admins have downloaded each file (`2/5 admins`).
  - Admin taps **Confirm & Free Cloud Space** (with safety warning if not all admins have downloaded yet) to delete the file from free cloud storage while keeping local admin copies intact.
- **Save Files & Monthly Backup Export (`CSV + files` ZIP)**:
  - One-tap save/share on every photo, video, and PDF.
  - Export any month as a ZIP containing `messages_YYYY-MM.csv` + `files/YYYY-MM/...` (pure client-side ZIP generator).
- **Admin App Lock**:
  - Optional 4–6 digit salted SHA-256 **PIN lock** on login & Vault tab, plus automatic hook for **Fingerprint / Face ID** (`@capgo/capacitor-native-biometric`) on native Android.
- **Dual Mode**:
  - **Local Demo Mode** works out of the box with no keys needed (test `ADMIN1`/`admin123`, `EMP001`/`emp123`, offline queue simulator).
  - **Live Cloud Mode** connects to free **Supabase** when `.env` keys are added.

## Next Steps

See [SETUP.md](./SETUP.md) for the exact step-by-step free setup for Supabase, iOS PWA hosting, and building your installable Android `.apk`.
