import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  CloudOff,
  Download,
  FileArchive,
  FileText,
  Film,
  HardDrive,
  Image as ImageIcon,
  Search,
  Trash2,
} from 'lucide-react';
import { CLOUD_QUOTA_BYTES, CLOUD_QUOTA_MB } from '../config';
import { useApp } from '../context/AppContext';
import { buildMonthlyBackupZip } from '../lib/backup';
import { formatBytes, formatDateTime, formatMonthKey } from '../lib/format';
import { exportBlobToPhone } from '../lib/nativeStorage';
import type { AttachmentItem, ChatMessage, FileKind } from '../types';

interface VaultRow {
  message: ChatMessage;
  att: AttachmentItem;
}

export function AdminVaultView() {
  const {
    messages,
    activeAdmins,
    cloudBytesUsed,
    ensureAttachmentLocal,
    confirmFreeCloudSpace,
    showToast,
  } = useApp();

  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | FileKind>('all');
  const [cloudFilter, setCloudFilter] = useState<'all' | 'in_cloud' | 'freed'>('all');
  const [selectedMonth, setSelectedMonth] = useState<string>(() => formatMonthKey(new Date().toISOString()));
  const [exporting, setExporting] = useState(false);
  const [confirmRow, setConfirmRow] = useState<VaultRow | null>(null);
  const [purgingId, setPurgingId] = useState<string | null>(null);

  const rows = useMemo<VaultRow[]>(() => {
    const out: VaultRow[] = [];
    for (const msg of messages) {
      for (const att of msg.attachments) {
        out.push({ message: msg, att });
      }
    }
    return out.sort((a, b) => b.att.created_at.localeCompare(a.att.created_at));
  }, [messages]);

  const monthOptions = useMemo(() => {
    const set = new Set<string>([formatMonthKey(new Date().toISOString())]);
    for (const m of messages) set.add(formatMonthKey(m.created_at));
    return Array.from(set).sort().reverse();
  }, [messages]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(({ message, att }) => {
      if (kindFilter !== 'all' && att.file_kind !== kindFilter) return false;
      if (cloudFilter === 'in_cloud' && att.cloud_purged) return false;
      if (cloudFilter === 'freed' && !att.cloud_purged) return false;
      if (q) {
        const hay = `${att.file_name} ${message.sender_name} ${message.sender_login_id} ${message.body}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rows, search, kindFilter, cloudFilter]);

  const usagePercent = Math.min(100, Math.round((cloudBytesUsed / CLOUD_QUOTA_BYTES) * 100));

  const handleSaveFile = async (att: AttachmentItem) => {
    try {
      const blob = await ensureAttachmentLocal(att);
      if (!blob) {
        showToast('File not found locally (already freed from cloud).');
        return;
      }
      await exportBlobToPhone(blob, att.file_name, att.mime_type);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save file.');
    }
  };

  const handleMonthlyBackup = async () => {
    setExporting(true);
    try {
      const { zipBlob, fileCount, missingCount, messageCount } = await buildMonthlyBackupZip(
        selectedMonth,
        messages,
        ensureAttachmentLocal
      );
      await exportBlobToPhone(zipBlob, `AELIOS_backup_${selectedMonth}.zip`, 'application/zip');
      const warn = missingCount > 0 ? ` (${missingCount} missing local files)` : '';
      showToast(`Exported ${messageCount} msgs & ${fileCount} files${warn}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Backup export failed.');
    } finally {
      setExporting(false);
    }
  };

  const handleConfirmPurge = async () => {
    if (!confirmRow) return;
    setPurgingId(confirmRow.att.id);
    try {
      await confirmFreeCloudSpace(confirmRow.att);
      setConfirmRow(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not free cloud space.');
    } finally {
      setPurgingId(null);
    }
  };

  return (
    <div className="scroll-smooth-touch h-full overflow-y-auto px-4 py-4">
      <div className="mx-auto max-w-2xl space-y-4">
        {/* Cloud Storage Gauge + Monthly Backup Export */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-200">
                <Cloud className="h-4 w-4 text-sky-400" />
                Free Cloud Relay
              </span>
              <span className="font-medium text-slate-400">
                {formatBytes(cloudBytesUsed)} / {CLOUD_QUOTA_MB} MB
              </span>
            </div>
            <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full transition-all ${
                  usagePercent > 80 ? 'bg-rose-500' : usagePercent > 55 ? 'bg-amber-500' : 'bg-sky-500'
                }`}
                style={{ width: `${Math.max(2, usagePercent)}%` }}
              />
            </div>
            <p className="mt-2 text-[11px] text-slate-400">
              Tap <strong>Confirm &amp; Free</strong> after admins download files to stay free forever.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-200">
              <FileArchive className="h-4 w-4 text-indigo-400" />
              Monthly Backup (CSV + Files)
            </span>
            <div className="mt-2.5 flex gap-2">
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-white outline-none focus:border-indigo-500"
              >
                {monthOptions.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={exporting}
                onClick={() => void handleMonthlyBackup()}
                className="shrink-0 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                {exporting ? 'Building…' : 'Export ZIP'}
              </button>
            </div>
            <p className="mt-2 text-[11px] text-slate-400">
              Includes full message log CSV + all locally stored attachments for that month.
            </p>
          </div>
        </div>

        {/* Search & Filters */}
        <div className="space-y-2.5 rounded-2xl border border-slate-800 bg-slate-900/60 p-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search filename, employee ID, or message…"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2 pl-9 pr-3 text-xs text-white placeholder-slate-500 outline-none focus:border-indigo-500"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'photo', 'video', 'pdf'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setKindFilter(k)}
                className={`rounded-full px-3 py-1 text-[11px] font-medium capitalize transition ${
                  kindFilter === k
                    ? 'bg-indigo-600 text-white'
                    : 'border border-slate-700 bg-slate-950 text-slate-400 hover:text-white'
                }`}
              >
                {k === 'all' ? 'All types' : k}
              </button>
            ))}
            <span className="mx-1 self-center text-slate-700">|</span>
            {([
              ['all', 'All'],
              ['in_cloud', 'In Cloud'],
              ['freed', 'Cloud Freed'],
            ] as const).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setCloudFilter(val)}
                className={`rounded-full px-3 py-1 text-[11px] font-medium transition ${
                  cloudFilter === val
                    ? 'bg-sky-600 text-white'
                    : 'border border-slate-700 bg-slate-950 text-slate-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Attachment List */}
        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-800 py-10 text-center text-xs text-slate-500">
            No matching attachments found in your archive.
          </div>
        ) : (
          <div className="space-y-2.5 pb-6">
            {filtered.map((row) => {
              const { message, att } = row;
              const Icon =
                att.file_kind === 'photo' ? ImageIcon : att.file_kind === 'video' ? Film : FileText;
              const downloadedCount = att.downloads.length;
              const totalAdmins = Math.max(activeAdmins.length, downloadedCount, 1);

              return (
                <div
                  key={att.id}
                  className="rounded-2xl border border-slate-800 bg-slate-900/90 p-3.5 shadow"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-800 text-indigo-300">
                        <Icon className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-white">{att.file_name}</p>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          {message.sender_name} ({message.sender_login_id}) •{' '}
                          {formatDateTime(att.created_at)} • {formatBytes(att.size_bytes)}
                        </p>
                        {message.body && (
                          <p className="mt-1 line-clamp-2 text-xs text-slate-300">{message.body}</p>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleSaveFile(att)}
                      title="Save file to phone"
                      className="shrink-0 rounded-xl border border-slate-700 bg-slate-800 p-2 text-slate-200 hover:bg-indigo-600 hover:text-white"
                    >
                      <Download className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Admin Download Tracking & Free Cloud Button */}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-2.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      {att.saved_locally ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 font-medium text-emerald-300">
                          <HardDrive className="h-3 w-3" /> Saved on this device
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 font-medium text-amber-300">
                          Not saved locally yet
                        </span>
                      )}

                      <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-2 py-0.5 font-medium text-sky-300">
                        <CheckCircle2 className="h-3 w-3" />
                        {downloadedCount}/{totalAdmins} admins downloaded
                      </span>
                    </div>

                    {att.cloud_purged ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2.5 py-1 text-[10px] font-semibold text-amber-300">
                        <CloudOff className="h-3 w-3" />
                        Cloud Freed{att.cloud_purged_by_name ? ` by ${att.cloud_purged_by_name}` : ''}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmRow(row)}
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/20"
                      >
                        <Trash2 className="h-3 w-3" />
                        Confirm &amp; Free Cloud Space
                      </button>
                    )}
                  </div>

                  {/* List of which admins have saved it locally */}
                  <div className="mt-2 flex flex-wrap gap-1">
                    {activeAdmins.map((adm) => {
                      const hasIt = att.downloads.some((d) => d.admin_id === adm.id);
                      return (
                        <span
                          key={adm.id}
                          className={`rounded px-1.5 py-0.5 text-[10px] ${
                            hasIt
                              ? 'bg-emerald-500/10 text-emerald-300'
                              : 'bg-slate-800/80 text-slate-500'
                          }`}
                        >
                          {hasIt ? '✓' : '○'} {adm.login_id}
                        </span>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Confirm & Free Cloud Space Modal */}
      {confirmRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-5 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl">
            <div className="mb-3 flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <h3 className="text-base font-semibold text-white">Free Cloud Space?</h3>
            </div>

            <p className="text-xs leading-relaxed text-slate-300">
              This will delete <strong>{confirmRow.att.file_name}</strong> (
              {formatBytes(confirmRow.att.size_bytes)}) from the free cloud server. Your copy on this
              admin device stays safe forever.
            </p>

            {confirmRow.att.downloads.length < activeAdmins.length && (
              <div className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
                Warning: Only <strong>{confirmRow.att.downloads.length}</strong> of{' '}
                <strong>{activeAdmins.length}</strong> active admins have downloaded this file
                locally yet! Admins who haven&apos;t downloaded it won&apos;t be able to fetch it
                from the cloud afterward.
              </div>
            )}

            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmRow(null)}
                disabled={Boolean(purgingId)}
                className="flex-1 rounded-xl border border-slate-700 bg-slate-800 py-2.5 text-xs font-semibold text-white hover:bg-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(purgingId)}
                onClick={() => void handleConfirmPurge()}
                className="flex-1 rounded-xl bg-rose-600 py-2.5 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
              >
                {purgingId ? 'Freeing…' : 'Confirm & Free'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
