export const APP_NAME = 'AELIOS';

/** Strict 10 MB per-file upload limit */
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export const ALLOWED_MIME_PREFIXES = ['image/', 'video/'];
export const ALLOWED_EXACT_MIMES = ['application/pdf'];

export const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
export const SUPABASE_ANON_KEY =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '';

export const IS_LIVE_MODE = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export const CLOUD_QUOTA_MB = Number(import.meta.env.VITE_CLOUD_QUOTA_MB ?? 1024) || 1024;
export const CLOUD_QUOTA_BYTES = CLOUD_QUOTA_MB * 1024 * 1024;

export const STORAGE_KEYS = {
  authSession: 'aelios.auth.session.v1',
  appLock: 'aelios.admin.lock.v1',
  demoSeeded: 'aelios.demo.seeded.v1',
  simulatedOffline: 'aelios.demo.offline.v1',
} as const;
