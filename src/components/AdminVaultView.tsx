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

  const selectableRows = useMemo(
    () => filtered.filter((r) => !r.att.cloud_purged),
    [filtered]
  );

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

  return (
    <div className="flex h-full flex-col">
      <div className="scroll-smooth-touch min-h-0 flex-1 overflow-y-auto px-4 py-4">
        <div className="mx-auto max-w-2xl space-y-4 pb-6">
          {/* Clean Cloud Storage Bar + Toggleable Backup */}
          <div className="rounded-2xl border border-slate-800/80 bg-slate-900/70 p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-200">
                    <Cloud className="h-4 w-4 text-sky-400" />
                    Cloud Storage
                  </span>
                  <span className="text-slate-400">
                    {formatBytes(cloudBytesUsed)} / {CLOUD_QUOTA_MB} MB
                  </span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full transition-all ${
                      usagePercent > 80
                        ? 'bg-rose-500'
                        : usagePercent > 55
                          ? 'bg-amber-500'
                          : 'bg-sky-500'
                    }`}
                    style={{ width: `${Math.max(2, usagePercent)}%` }}
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowBackup((v) => !v)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition ${
                  showBackup
                    ? 'border-indigo-500/50 bg-indigo-500/15 text-indigo-200'
                    : 'border-slate-700/80 bg-slate-950/60 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <FileArchive className="h-3.5 w-3.5" />
                Backup
              </button>
            </div>

            {showBackup && (
              <div className="mt-3.5 flex items-center gap-2 border-t border-slate-800/80 pt-3.5">
                <select
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-indigo-500"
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
                  className="shrink-0 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  {exporting ? 'Exporting…' : 'Export ZIP'}
                </button>
              </div>
            )}
          </div>

          {/* Clean Single-Row Search & Filters */}
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search file or sender…"
                className="w-full rounded-xl border border-slate-800 bg-slate-900/80 py-2.5 pl-9 pr-3 text-xs text-white placeholder-slate-500 outline-none focus:border-indigo-500"
              />
            </div>
            <div className="flex gap-2">
              <select
                value={kindFilter}
                onChange={(e) => setKindFilter(e.target.value as 'all' | FileKind)}
                className="flex-1 rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-2.5 text-xs text-slate-200 outline-none focus:border-indigo-500 sm:flex-none"
              >
                <option value="all">All types</option>
                <option value="photo">Photos</option>
                <option value="video">Videos</option>
                <option value="pdf">PDFs</option>
              </select>
              <select
                value={cloudFilter}
                onChange={(e) => setCloudFilter(e.target.value as 'all' | 'in_cloud' | 'freed')}
                className="flex-1 rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-2.5 text-xs text-slate-200 outline-none focus:border-indigo-500 sm:flex-none"
              >
                <option value="all">All status</option>
                <option value="in_cloud">In Cloud</option>
                <option value="freed">Freed</option>
              </select>
            </div>
          </div>

          {/* Selection Control Row */}
          <div className="flex items-center justify-between px-1">
            {selectableRows.length > 0 ? (
              <button
                type="button"
                onClick={toggleSelectAll}
                className="inline-flex items-center gap-2 text-xs font-medium text-slate-300 hover:text-white"
              >
                <span
                  className={`flex h-4 w-4 items-center justify-center rounded border transition ${
                    allVisibleSelected
                      ? 'border-indigo-500 bg-indigo-600 text-white'
                      : 'border-slate-600 bg-slate-900'
                  }`}
                >
                  {allVisibleSelected && <Check className="h-3 w-3" />}
                </span>
                {allVisibleSelected
                  ? 'Clear selection'
                  : `Select all in cloud (${selectableRows.length})`}
              </button>
            ) : (
              <span className="text-xs text-slate-500">All visible files are freed from cloud</span>
            )}

            <span className="text-[11px] text-slate-500">
              {filtered.length} {filtered.length === 1 ? 'file' : 'files'}
            </span>
          </div>

          {/* Clean, Airy Attachment List */}
          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-800 py-14 text-center text-xs text-slate-500">
              No matching files in your vault.
            </div>
          ) : (
            <div className="space-y-2">
              {filtered.map(({ message, att }) => {
                const Icon =
                  att.file_kind === 'photo'
                    ? ImageIcon
                    : att.file_kind === 'video'
                      ? Film
                      : FileText;
                const iconTone =
                  att.file_kind === 'photo'
                    ? 'bg-indigo-500/15 text-indigo-300'
                    : att.file_kind === 'video'
                      ? 'bg-sky-500/15 text-sky-300'
                      : 'bg-amber-500/15 text-amber-300';

                const isSelected = !att.cloud_purged && selectedIds.has(att.id);
                const isExpanded = expandedId === att.id;
                const downloadedCount = att.downloads.length;
                const totalAdmins = Math.max(activeAdmins.length, downloadedCount, 1);

                return (
                  <div
                    key={att.id}
                    className={`rounded-2xl border transition ${
                      isSelected
                        ? 'border-indigo-500/60 bg-indigo-500/10'
                        : 'border-slate-800/80 bg-slate-900/75 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-3 p-3">
                      {/* Select Checkbox (for in-cloud files) */}
                      {att.cloud_purged ? (
                        <div
                          title="Already freed from cloud"
                          className="flex h-5 w-5 shrink-0 items-center justify-center text-slate-600"
                        >
                          <CloudOff className="h-4 w-4" />
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => toggleSelect(att.id)}
                          aria-label={`Select ${att.file_name}`}
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition ${
                            isSelected
                              ? 'border-indigo-500 bg-indigo-600 text-white'
                              : 'border-slate-600 bg-slate-950/60 hover:border-slate-400'
                          }`}
                        >
                          {isSelected && <Check className="h-3.5 w-3.5" />}
                        </button>
                      )}

                      {/* File Icon */}
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconTone}`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>

                      {/* Main Info (2 clean lines) */}
                      <button
                        type="button"
                        onClick={() => (att.cloud_purged ? setExpandedId(isExpanded ? null : att.id) : toggleSelect(att.id))}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className="truncate text-sm font-medium text-white">{att.file_name}</p>
                        <p className="mt-0.5 truncate text-[11px] text-slate-400">
                          {message.sender_name} · {formatDateTime(att.created_at)} ·{' '}
                          {formatBytes(att.size_bytes)}
                        </p>
                      </button>

                      {/* Right Actions */}
                      <div className="flex shrink-0 items-center gap-1.5">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                            att.cloud_purged
                              ? 'bg-slate-800 text-slate-400'
                              : downloadedCount >= activeAdmins.length && activeAdmins.length > 0
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-sky-500/15 text-sky-300'
                          }`}
                        >
                          {att.cloud_purged ? 'Freed' : `${downloadedCount}/${totalAdmins}`}
                        </span>

                        <button
                          type="button"
                          onClick={() => void handleSaveFile(att)}
                          title="Save file to phone"
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                        >
                          <Download className="h-4 w-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : att.id)}
                          title={isExpanded ? 'Hide details' : 'Show details'}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-800 hover:text-slate-200"
                        >
                          {isExpanded ? (
                            <ChevronUp className="h-4 w-4" />
                          ) : (
                            <ChevronDown className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Expandable Details (keeps list clutter-free!) */}
                    {isExpanded && (
                      <div className="space-y-2.5 border-t border-slate-800/70 px-3.5 py-3 text-[11px]">
                        {message.body && (
                          <p className="text-xs leading-relaxed text-slate-300">{message.body}</p>
                        )}
                        <div className="flex flex-wrap items-center gap-2 text-slate-400">
                          <span className="inline-flex items-center gap-1">
                            <HardDrive className="h-3 w-3 text-emerald-400" />
                            {att.saved_locally ? 'Saved on this device' : 'Not saved locally yet'}
                          </span>
                          {att.cloud_purged && att.cloud_purged_by_name && (
                            <span className="text-amber-300">
                              · Freed by {att.cloud_purged_by_name}
                            </span>
                          )}
                        </div>
                        {activeAdmins.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {activeAdmins.map((adm) => {
                              const hasIt = att.downloads.some((d) => d.admin_id === adm.id);
                              return (
                                <span
                                  key={adm.id}
                                  className={`rounded-md px-2 py-0.5 text-[10px] font-medium ${
                                    hasIt
                                      ? 'bg-emerald-500/15 text-emerald-300'
                                      : 'bg-slate-800 text-slate-500'
                                  }`}
                                >
                                  {hasIt ? '✓' : '○'} {adm.login_id}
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

      {/* Bottom Action Bar (appears only when files are selected) */}
      {selectedRows.length > 0 && (
        <div className="shrink-0 border-t border-slate-800 bg-slate-900/95 px-4 py-3 backdrop-blur">
          <div className="mx-auto flex max-w-2xl items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white">
                {selectedRows.length} selected ({formatBytes(selectedBytes)})
              </p>
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="text-[11px] text-slate-400 hover:text-white"
              >
                Clear
              </button>
            </div>
            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-rose-600/20 hover:bg-rose-500"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Confirm &amp; Free Cloud
            </button>
          </div>
        </div>
      )}

      {/* Confirm Batch Free Cloud Space Modal */}
      {confirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-5 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl">
            <div className="mb-3 flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <h3 className="text-base font-semibold text-white">
                Free {selectedRows.length} {selectedRows.length === 1 ? 'file' : 'files'}?
              </h3>
            </div>

            <p className="text-xs leading-relaxed text-slate-300">
              Deletes <strong>{selectedRows.length}</strong> selected{' '}
              {selectedRows.length === 1 ? 'file' : 'files'} ({formatBytes(selectedBytes)}) from
              cloud storage. Copies saved on this admin device stay safe forever.
            </p>

            {incompleteSelectedCount > 0 && (
              <div className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
                <strong>{incompleteSelectedCount}</strong> selected{' '}
                {incompleteSelectedCount === 1 ? 'file has' : 'files have'} not been downloaded by
                all {activeAdmins.length} active admins yet. Admins without a local copy won&apos;t
                be able to fetch them afterward.
              </div>
            )}

            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                disabled={purging}
                className="flex-1 rounded-xl border border-slate-700 bg-slate-800 py-2.5 text-xs font-semibold text-white hover:bg-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={purging}
                onClick={() => void handleConfirmBatchPurge()}
                className="flex-1 rounded-xl bg-rose-600 py-2.5 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
              >
                {purging ? 'Freeing…' : 'Confirm & Free'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
