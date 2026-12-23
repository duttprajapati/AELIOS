import { ALLOWED_EXACT_MIMES, ALLOWED_MIME_PREFIXES, MAX_FILE_BYTES } from '../config';
import type { FileKind } from '../types';

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let idx = 0;
  let value = bytes;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx++;
  }
  return `${value >= 10 || idx === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[idx]}`;
}

export function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatMonthKey(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'unknown';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function detectFileKind(mimeType: string, fileName = ''): FileKind {
  const lowerMime = mimeType.toLowerCase();
  const lowerName = fileName.toLowerCase();
  if (lowerMime.startsWith('image/')) return 'photo';
  if (lowerMime.startsWith('video/')) return 'video';
  if (lowerMime === 'application/pdf' || lowerName.endsWith('.pdf')) return 'pdf';
  return 'other';
}

export function sanitizeFileName(name: string): string {
  const cleaned = name.replace(/[<>:"/\\|?*\x00-\x1F]/g, '_').trim();
  return cleaned || 'attachment';
}

export function validateAttachmentFile(file: File): string | null {
  if (file.size <= 0) {
    return `"${file.name}" is empty.`;
  }
  if (file.size > MAX_FILE_BYTES) {
    return `"${file.name}" is ${formatBytes(file.size)}. Maximum allowed size is 10 MB per file.`;
  }
  const mime = (file.type || '').toLowerCase();
  const nameLower = file.name.toLowerCase();
  const isAllowed =
    ALLOWED_EXACT_MIMES.includes(mime) ||
    ALLOWED_MIME_PREFIXES.some((p) => mime.startsWith(p)) ||
    nameLower.endsWith('.pdf') ||
    /\.(jpe?g|png|gif|webp|heic|heif|mp4|mov|webm|m4v|3gp)$/.test(nameLower);

  if (!isAllowed) {
    return `"${file.name}" is not supported. Please attach a photo, video, or PDF.`;
  }
  return null;
}

export function normalizeLoginId(id: string): string {
  return id.trim().toUpperCase();
}

export function loginIdToEmail(loginId: string): string {
  const clean = loginId.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
  return `${clean}@aelios.local`;
}
