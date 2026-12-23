import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudOff,
  Download,
  FileArchive,
  FileText,
  Film,
  HardDrive,
  Image as ImageIcon,
  Search,
  Sparkles,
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
    confirmFreeCloudSpaceMany,
    clearLocalDeviceCache,
    resetVaultCompletely,
    showToast,
  } = useApp();

  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | FileKind>('all');
  const [cloudFilter, setCloudFilter] = useState<'all' | 'in_cloud' | 'freed'>('all');
  const [selectedMonth, setSelectedMonth] = useState<string>(() =>
    formatMonthKey(new Date().toISOString())
  );
  const [exporting, setExporting] = useState(false);
  const [showBackup, setShowBackup] = useState(false);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [cleanupOpen, setCleanupOpen] = useState(false);
  const [purging, setPurging] = useState(false);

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

  const allInCloudRows = useMemo(() => rows.filter((r) => !r.att.cloud_purged), [rows]);
  const selectableRows = useMemo(() => filtered.filter((r) => !r.att.cloud_purged), [filtered]);
  const selectedRows = useMemo(
    () => rows.filter((r) => !r.att.cloud_purged && selectedIds.has(r.att.id)),
    [rows, selectedIds]
  );

  const selectedBytes = useMemo(
    () => selectedRows.reduce((sum, r) => sum + r.att.size_bytes, 0),
    [selectedRows]
  );

  const incompleteSelectedCount = useMemo(
    () => selectedRows.filter((r) => r.att.downloads.length < activeAdmins.length).length,
    [selectedRows, activeAdmins.length]
  );

  const allVisibleSelected =
    selectableRows.length > 0 && selectableRows.every((r) => selectedIds.has(r.att.id));

  const usagePercent = Math.min(100, Math.round((cloudBytesUsed / CLOUD_QUOTA_BYTES) * 100));

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        for (const r of selectableRows) next.delete(r.att.id);
      } else {
        for (const r of selectableRows) next.add(r.att.id);
      }
      return next;
    });
  };

  const handleSaveFile = async (att: AttachmentItem) => {
    try {
      const blob = await ensureAttachmentLocal(att);
      if (!blob) {
        showToast('File unavailable.');
        return;
      }
      await exportBlobToPhone(blob, att.file_name, att.mime_type);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save.');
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
      const warn = missingCount > 0 ? ` (${missingCount} missing)` : '';
      showToast(`Exported ${messageCount} msgs · ${fileCount} files${warn}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Backup failed.');
    } finally {
      setExporting(false);
    }
  };

  const handleConfirmBatchPurge = async () => {
    if (selectedRows.length === 0) return;
    setPurging(true);
    try {
      await confirmFreeCloudSpaceMany(selectedRows.map((r) => r.att));
      setSelectedIds(new Set());
      setConfirmOpen(false);
    } finally {
      setPurging(false);
    }
  };

  const handleFreeAllCloud = async () => {
    setPurging(true);
    try {
      await confirmFreeCloudSpaceMany(allInCloudRows.map((r) => r.att));
      setSelectedIds(new Set());
      setCleanupOpen(false);
    } finally {
      setPurging(false);
    }
  };

  const handleClearDeviceCache = async () => {
    setPurging(true);
    try {
      await clearLocalDeviceCache();
      setCleanupOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not clear cache.');
    } finally {
      setPurging(false);
    }
  };

  const handleFullReset = async () => {
    setPurging(true);
    try {
      await resetVaultCompletely();
      setSelectedIds(new Set());
      setCleanupOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Vault reset failed.');
    } finally {
      setPurging(false);
    }
  };

  return (
    <div className="flex h-full flex-col bg-black">
      <div className="scroll-smooth-touch min-h-0 flex-1 overflow-y-auto px-4 py-4">
        <div className="mx-auto max-w-2xl space-y-3.5 pb-6">
          {/* Storage Card */}
          <div className="rounded-2xl border border-white/[0.08] bg-[#141416] p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-medium text-white">
                <Cloud className="h-4 w-4 text-[#0a84ff]" />
                <span>{formatBytes(cloudBytesUsed)}</span>
                <span className="text-zinc-500">/ {CLOUD_QUOTA_MB} MB</span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowBackup((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-medium transition ${
                    showBackup
                      ? 'bg-white text-black'
                      : 'bg-white/[0.08] text-zinc-200 hover:bg-white/[0.14]'
                  }`}
                >
                  <FileArchive className="h-3 w-3" />
                  Export
                </button>
                <button
                  type="button"
                  onClick={() => setCleanupOpen(true)}
                  className="inline-flex items-center gap-1 rounded-full bg-white/[0.08] px-3 py-1.5 text-[11px] font-medium text-zinc-200 transition hover:bg-white/[0.14]"
                >
                  <Sparkles className="h-3 w-3 text-[#0a84ff]" />
                  Clean Up
                </button>
              </div>
            </div>

            <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/[0.08]">
              <div
                className={`h-full transition-all ${
                  usagePercent > 80 ? 'bg-rose-500' : 'bg-[#0a84ff]'
                }`}
                style={{ width: `${Math.max(cloudBytesUsed > 0 ? 3 : 0, usagePercent)}%` }}
              />
            </div>

            {showBackup && (
              <div className="mt-3.5 flex items-center gap-2 border-t border-white/[0.07] pt-3">
                <select
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="flex-1 rounded-xl border border-white/[0.08] bg-black px-3 py-2 text-xs text-white outline-none focus:border-[#0a84ff]"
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
                  className="shrink-0 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-black hover:bg-zinc-200 disabled:opacity-50"
                >
                  {exporting ? 'Exporting…' : 'ZIP'}
                </button>
              </div>
            )}
          </div>

          {/* Search & Filters */}
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search"
                className="w-full rounded-xl border border-white/[0.08] bg-[#141416] py-2.5 pl-9 pr-3 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#0a84ff]"
              />
            </div>
            <div className="flex gap-2">
              <select
                value={kindFilter}
                onChange={(e) => setKindFilter(e.target.value as 'all' | FileKind)}
                className="flex-1 rounded-xl border border-white/[0.08] bg-[#141416] px-3 py-2.5 text-xs text-zinc-200 outline-none focus:border-[#0a84ff] sm:flex-none"
              >
                <option value="all">All types</option>
                <option value="photo">Photos</option>
                <option value="video">Videos</option>
                <option value="pdf">PDFs</option>
              </select>
              <select
                value={cloudFilter}
                onChange={(e) => setCloudFilter(e.target.value as 'all' | 'in_cloud' | 'freed')}
                className="flex-1 rounded-xl border border-white/[0.08] bg-[#141416] px-3 py-2.5 text-xs text-zinc-200 outline-none focus:border-[#0a84ff] sm:flex-none"
              >
                <option value="all">All</option>
                <option value="in_cloud">Cloud</option>
                <option value="freed">Freed</option>
              </select>
            </div>
          </div>

          {/* Selection Row */}
          {selectableRows.length > 0 && (
            <div className="flex items-center justify-between px-1">
              <button
                type="button"
                onClick={toggleSelectAll}
                className="inline-flex items-center gap-2 text-xs text-zinc-400 hover:text-white"
              >
                <span
                  className={`flex h-4 w-4 items-center justify-center rounded border transition ${
                    allVisibleSelected
                      ? 'border-[#0a84ff] bg-[#0a84ff] text-white'
                      : 'border-zinc-600 bg-transparent'
                  }`}
                >
                  {allVisibleSelected && <Check className="h-3 w-3" />}
                </span>
                {allVisibleSelected ? 'Clear selection' : `Select all (${selectableRows.length})`}
              </button>
              <span className="text-[11px] text-zinc-500">{filtered.length} files</span>
            </div>
          )}

          {/* File List */}
          {filtered.length === 0 ? (
            <div className="py-16 text-center text-xs text-zinc-600">Vault is empty</div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#141416] divide-y divide-white/[0.06]">
              {filtered.map(({ message, att }) => {
                const Icon =
                  att.file_kind === 'photo'
                    ? ImageIcon
                    : att.file_kind === 'video'
                      ? Film
                      : FileText;

                const isSelected = !att.cloud_purged && selectedIds.has(att.id);
                const isExpanded = expandedId === att.id;
                const downloadedCount = att.downloads.length;
                const totalAdmins = Math.max(activeAdmins.length, downloadedCount, 1);

                return (
                  <div
                    key={att.id}
                    className={`transition ${isSelected ? 'bg-[#0a84ff]/10' : ''}`}
                  >
                    <div className="flex items-center gap-3 px-3.5 py-3">
                      {att.cloud_purged ? (
                        <div className="flex h-5 w-5 shrink-0 items-center justify-center text-zinc-600">
                          <CloudOff className="h-3.5 w-3.5" />
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => toggleSelect(att.id)}
                          aria-label={`Select ${att.file_name}`}
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition ${
                            isSelected
                              ? 'border-[#0a84ff] bg-[#0a84ff] text-white'
                              : 'border-zinc-600 hover:border-zinc-400'
                          }`}
                        >
                          {isSelected && <Check className="h-3 w-3" strokeWidth={3} />}
                        </button>
                      )}

                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-zinc-200">
                        <Icon className="h-4 w-4" />
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          att.cloud_purged
                            ? setExpandedId(isExpanded ? null : att.id)
                            : toggleSelect(att.id)
                        }
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className="truncate text-[13px] font-medium text-white">
                          {att.file_name}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-zinc-500">
                          {message.sender_name} · {formatBytes(att.size_bytes)}
                        </p>
                      </button>

                      <div className="flex shrink-0 items-center gap-1">
                        <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] font-medium text-zinc-300">
                          {att.cloud_purged ? 'Freed' : `${downloadedCount}/${totalAdmins}`}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleSaveFile(att)}
                          title="Save"
                          className="rounded-full p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
                        >
                          <Download className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : att.id)}
                          aria-label="Details"
                          className="rounded-full p-1.5 text-zinc-500 hover:bg-white/10 hover:text-white"
                        >
                          {isExpanded ? (
                            <ChevronUp className="h-4 w-4" />
                          ) : (
                            <ChevronDown className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="space-y-2 border-t border-white/[0.06] bg-black/30 px-4 py-3 text-[11px]">
                        <p className="text-zinc-500">{formatDateTime(att.created_at)}</p>
                        {message.body && (
                          <p className="text-xs leading-relaxed text-zinc-300">{message.body}</p>
                        )}
                        <div className="flex flex-wrap items-center gap-2 text-zinc-400">
                          <span className="inline-flex items-center gap-1">
                            <HardDrive className="h-3 w-3 text-[#0a84ff]" />
                            {att.saved_locally ? 'Saved locally' : 'Cloud only'}
                          </span>
                          {att.cloud_purged_by_name && (
                            <span>· Freed by {att.cloud_purged_by_name}</span>
                          )}
                        </div>
                        {activeAdmins.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {activeAdmins.map((adm) => {
                              const hasIt = att.downloads.some((d) => d.admin_id === adm.id);
                              return (
                                <span
                                  key={adm.id}
                                  className={`rounded-full px-2 py-0.5 text-[10px] ${
                                    hasIt
                                      ? 'bg-white text-black font-medium'
                                      : 'bg-white/[0.06] text-zinc-500'
                                  }`}
                                >
                                  {hasIt ? '✓ ' : ''}
                                  {adm.login_id}
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Multi-Select Action Bar */}
      {selectedRows.length > 0 && (
        <div className="shrink-0 border-t border-white/[0.08] bg-black/95 px-4 py-3 backdrop-blur-xl">
          <div className="mx-auto flex max-w-2xl items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-white">
                {selectedRows.length} selected · {formatBytes(selectedBytes)}
              </p>
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="text-[11px] text-zinc-400 hover:text-white"
              >
                Clear
              </button>
            </div>
            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Free Cloud
            </button>
          </div>
        </div>
      )}

      {/* Batch Free Cloud Confirmation */}
      {confirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-6 backdrop-blur-sm">
          <div className="w-full max-w-[320px] rounded-[24px] border border-white/10 bg-[#1c1c1e] p-5 text-center shadow-2xl">
            <h3 className="text-[16px] font-semibold text-white">
              Free {selectedRows.length} {selectedRows.length === 1 ? 'file' : 'files'}?
            </h3>
            <p className="mt-2 text-xs text-zinc-400">
              Removes {formatBytes(selectedBytes)} from cloud. Local copies stay safe.
            </p>
            {incompleteSelectedCount > 0 && (
              <div className="mt-3 rounded-xl bg-amber-500/15 px-3 py-2 text-[11px] text-amber-300">
                <AlertTriangle className="mr-1 inline h-3 w-3" />
                {incompleteSelectedCount} not yet saved by all admins.
              </div>
            )}
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                disabled={purging}
                onClick={() => setConfirmOpen(false)}
                className="flex-1 rounded-xl bg-white/10 py-2.5 text-xs font-semibold text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={purging}
                onClick={() => void handleConfirmBatchPurge()}
                className="flex-1 rounded-xl bg-rose-600 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                {purging ? 'Freeing…' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Vault Clean Up / Full Reset Sheet */}
      {cleanupOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-6 backdrop-blur-sm">
          <div className="w-full max-w-[340px] rounded-[24px] border border-white/10 bg-[#1c1c1e] p-5 shadow-2xl">
            <h3 className="text-center text-[16px] font-semibold text-white">Vault Cleanup</h3>
            <p className="mt-1 text-center text-xs text-zinc-500">Choose what to clear</p>

            <div className="mt-4 space-y-2">
              <button
                type="button"
                disabled={purging || allInCloudRows.length === 0}
                onClick={() => void handleFreeAllCloud()}
                className="flex w-full items-center justify-between rounded-2xl bg-white/[0.06] px-4 py-3 text-left transition hover:bg-white/[0.1] disabled:opacity-35"
              >
                <div>
                  <p className="text-xs font-semibold text-white">Free All Cloud Storage</p>
                  <p className="text-[11px] text-zinc-400">Keep local copies on this device</p>
                </div>
                <span className="text-[11px] font-medium text-[#0a84ff]">
                  {allInCloudRows.length}
                </span>
              </button>

              <button
                type="button"
                disabled={purging}
                onClick={() => void handleClearDeviceCache()}
                className="flex w-full items-center justify-between rounded-2xl bg-white/[0.06] px-4 py-3 text-left transition hover:bg-white/[0.1] disabled:opacity-35"
              >
                <div>
                  <p className="text-xs font-semibold text-white">Clear Device Cache</p>
                  <p className="text-[11px] text-zinc-400">Free storage on this phone only</p>
                </div>
                <HardDrive className="h-4 w-4 text-zinc-400" />
              </button>

              <button
                type="button"
                disabled={purging}
                onClick={() => void handleFullReset()}
                className="flex w-full items-center justify-between rounded-2xl bg-rose-500/15 px-4 py-3 text-left transition hover:bg-rose-500/25 disabled:opacity-35"
              >
                <div>
                  <p className="text-xs font-semibold text-rose-300">Complete Vault Reset</p>
                  <p className="text-[11px] text-rose-200/70">
                    Delete all messages, cloud &amp; local files
                  </p>
                </div>
                <Trash2 className="h-4 w-4 text-rose-400" />
              </button>
            </div>

            <button
              type="button"
              disabled={purging}
              onClick={() => setCleanupOpen(false)}
              className="mt-4 w-full rounded-xl bg-white/10 py-2.5 text-xs font-semibold text-white hover:bg-white/15"
            >
              {purging ? 'Working…' : 'Close'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
