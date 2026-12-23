import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { idbClear, idbDelete, idbGet, idbPut, type StoredBlobRecord } from './idb';
import { sanitizeFileName } from './format';

const ARCHIVE_DIR = 'aelios_archive';

export const isNativeAndroid = () =>
  Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result ?? '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const clean = base64.includes(',') ? base64.split(',')[1] : base64;
  const binStr = atob(clean);
  const len = binStr.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binStr.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType || 'application/octet-stream' });
}

function nativePathFor(attachmentId: string, fileName: string) {
  return `${ARCHIVE_DIR}/${attachmentId}_${sanitizeFileName(fileName)}`;
}

/** Persist an attachment permanently on the admin's device (Filesystem on Android, IndexedDB on iOS/Web PWA). */
export async function saveAdminLocalFile(
  attachmentId: string,
  fileName: string,
  mimeType: string,
  blob: Blob
): Promise<void> {
  if (isNativeAndroid()) {
    try {
      const base64 = await blobToBase64(blob);
      await Filesystem.writeFile({
        path: nativePathFor(attachmentId, fileName),
        data: base64,
        directory: Directory.Data,
        recursive: true,
      });
      // Save lightweight metadata marker in IndexedDB for instant offline lookup
      await idbPut<StoredBlobRecord>('admin_files', {
        id: attachmentId,
        file_name: fileName,
        mime_type: mimeType,
        size_bytes: blob.size,
        blob: new Blob([], { type: mimeType }), // real bytes live on native Filesystem
        saved_at: new Date().toISOString(),
      });
      return;
    } catch {
      // Fallback to IndexedDB below if native write ever fails
    }
  }

  await idbPut<StoredBlobRecord>('admin_files', {
    id: attachmentId,
    file_name: fileName,
    mime_type: mimeType,
    size_bytes: blob.size,
    blob,
    saved_at: new Date().toISOString(),
  });
}

export async function hasAdminLocalFile(attachmentId: string): Promise<boolean> {
  const rec = await idbGet<StoredBlobRecord>('admin_files', attachmentId);
  return Boolean(rec);
}

export async function readAdminLocalFile(
  attachmentId: string,
  fileName: string,
  mimeType: string
): Promise<Blob | null> {
  if (isNativeAndroid()) {
    try {
      const res = await Filesystem.readFile({
        path: nativePathFor(attachmentId, fileName),
        directory: Directory.Data,
      });
      if (typeof res.data === 'string') {
        return base64ToBlob(res.data, mimeType);
      }
      return res.data;
    } catch {
      // Fall through to IndexedDB
    }
  }

  const rec = await idbGet<StoredBlobRecord>('admin_files', attachmentId);
  if (rec && rec.blob && rec.blob.size > 0) {
    return rec.blob;
  }
  return null;
}

export async function removeAdminLocalFile(attachmentId: string, fileName: string): Promise<void> {
  if (isNativeAndroid()) {
    try {
      await Filesystem.deleteFile({
        path: nativePathFor(attachmentId, fileName),
        directory: Directory.Data,
      });
    } catch {
      // ignore if missing
    }
  }
  await idbDelete('admin_files', attachmentId);
}

/** Clear all locally cached admin archive files (and optionally cached messages). */
export async function clearAllAdminLocalStorage(includeMessages = false): Promise<void> {
  if (isNativeAndroid()) {
    try {
      await Filesystem.rmdir({
        path: ARCHIVE_DIR,
        directory: Directory.Data,
        recursive: true,
      });
    } catch {
      // ignore if folder does not exist
    }
  }
  await idbClear('admin_files');
  if (includeMessages) {
    await idbClear('admin_messages');
  }
}

/** Save/share a file to the user's phone (Downloads, Photos, Files app, WhatsApp, etc.). */
export async function exportBlobToPhone(blob: Blob, fileName: string, mimeType: string): Promise<void> {
  const safe = sanitizeFileName(fileName);

  if (isNativeAndroid()) {
    const base64 = await blobToBase64(blob);
    const cachePath = `exports/${Date.now()}_${safe}`;
    await Filesystem.writeFile({
      path: cachePath,
      data: base64,
      directory: Directory.Cache,
      recursive: true,
    });
    const uriRes = await Filesystem.getUri({ path: cachePath, directory: Directory.Cache });
    await Share.share({
      title: safe,
      url: uriRes.uri,
      dialogTitle: `Save or share ${safe}`,
    });
    return;
  }

  // On iOS / Android PWA try native Web Share API with File support first
  try {
    const file = new File([blob], safe, { type: mimeType || blob.type || 'application/octet-stream' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: safe });
      return;
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return;
  }

  // Standard browser download fallback
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safe;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/** Optional native biometric bridge (activates automatically if @capgo/capacitor-native-biometric is installed). */
interface NativeBiometricPlugin {
  isAvailable(): Promise<{ isAvailable: boolean }>;
  verifyIdentity(opts: {
    reason: string;
    title: string;
    subtitle?: string;
    useFallback?: boolean;
  }): Promise<void>;
}

function getNativeBiometric(): NativeBiometricPlugin | null {
  const win = window as unknown as {
    Capacitor?: { Plugins?: { NativeBiometric?: NativeBiometricPlugin } };
  };
  return win.Capacitor?.Plugins?.NativeBiometric ?? null;
}

export async function isBiometricAvailable(): Promise<boolean> {
  const plugin = getNativeBiometric();
  if (!plugin) return false;
  try {
    const res = await plugin.isAvailable();
    return Boolean(res.isAvailable);
  } catch {
    return false;
  }
}

export async function verifyBiometric(reason = 'Unlock AELIOS Admin Vault'): Promise<boolean> {
  const plugin = getNativeBiometric();
  if (!plugin) return false;
  try {
    await plugin.verifyIdentity({
      reason,
      title: 'AELIOS Admin Lock',
      subtitle: 'Verify your identity',
      useFallback: true,
    });
    return true;
  } catch {
    return false;
  }
}
