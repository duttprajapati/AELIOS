import { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  CloudOff,
  Download,
  FileText,
  Film,
  HardDrive,
  Image as ImageIcon,
  Reply,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatBytes, formatTime } from '../lib/format';
import { exportBlobToPhone } from '../lib/nativeStorage';
import type { AttachmentItem, ChatMessage } from '../types';

function AttachmentCard({ att, isMine }: { att: AttachmentItem; isMine: boolean }) {
  const { session, ensureAttachmentLocal, activeAdmins, showToast } = useApp();
  const isAdmin = session?.user.role === 'admin';
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let url: string | null = null;
    let active = true;

    // Auto-render inline thumbnail for images saved locally (or small active cloud images)
    if (att.file_kind === 'photo' && (att.saved_locally || !att.cloud_purged)) {
      ensureAttachmentLocal(att)
        .then((blob) => {
          if (!blob || !active) return;
          url = URL.createObjectURL(blob);
          setPreviewUrl(url);
        })
        .catch(() => undefined);
    }
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [att, ensureAttachmentLocal]);

  const handleOpenOrSave = async () => {
    setBusy(true);
    try {
      const blob = await ensureAttachmentLocal(att);
      if (!blob) {
        showToast(
          att.cloud_purged
            ? 'Freed from cloud — not stored on this device.'
            : 'Attachment unavailable offline.'
        );
        return;
      }
      await exportBlobToPhone(blob, att.file_name, att.mime_type);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to open file.');
    } finally {
      setBusy(false);
    }
  };

  const Icon =
    att.file_kind === 'photo' ? ImageIcon : att.file_kind === 'video' ? Film : FileText;

  return (
    <div
      className={`overflow-hidden rounded-xl border ${
        isMine
          ? 'border-indigo-300/25 bg-indigo-950/40'
          : 'border-slate-700/80 bg-slate-950/60'
      }`}
    >
      {att.file_kind === 'photo' && previewUrl && (
        <button
          type="button"
          onClick={() => void handleOpenOrSave()}
          className="block w-full overflow-hidden bg-slate-900"
        >
          <img
            src={previewUrl}
            alt={att.file_name}
            className="max-h-56 w-full object-cover transition hover:opacity-95"
          />
        </button>
      )}

      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-slate-300">
            <Icon className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-white">{att.file_name}</p>
            <p className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-400">
              <span>{formatBytes(att.size_bytes)}</span>
              {isAdmin && att.saved_locally && (
                <span className="inline-flex items-center gap-0.5 text-emerald-400">
                  <HardDrive className="h-2.5 w-2.5" /> Local
                </span>
              )}
              {isAdmin && att.cloud_purged && (
                <span className="inline-flex items-center gap-0.5 text-amber-300">
                  <CloudOff className="h-2.5 w-2.5" /> Cloud Freed
                </span>
              )}
              {isAdmin && !att.cloud_purged && activeAdmins.length > 0 && (
                <span className="inline-flex items-center gap-0.5 text-sky-300">
                  <CheckCircle2 className="h-2.5 w-2.5" />
                  {att.downloads.length}/{activeAdmins.length} admins
                </span>
              )}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleOpenOrSave()}
          disabled={busy || (att.cloud_purged && !att.saved_locally)}
          title="Save / open file"
          className="shrink-0 rounded-lg bg-slate-800 p-2 text-slate-200 hover:bg-indigo-600 hover:text-white disabled:opacity-40"
        >
          <Download className={`h-3.5 w-3.5 ${busy ? 'animate-pulse' : ''}`} />
        </button>
      </div>
    </div>
  );
}

export function MessageBubble({
  message,
  onReply,
}: {
  message: ChatMessage;
  onReply: (msg: ChatMessage) => void;
}) {
  const { session } = useApp();
  const isMine = session?.user.id === message.sender_id;

  return (
    <div className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`group max-w-[86%] rounded-2xl px-3.5 py-2.5 shadow-md sm:max-w-[72%] ${
          isMine
            ? 'rounded-br-md bg-indigo-600 text-white'
            : 'rounded-bl-md border border-slate-800 bg-slate-900 text-slate-100'
        }`}
      >
        <div className="mb-1 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <span className={`text-[11px] font-semibold ${isMine ? 'text-indigo-100' : 'text-sky-300'}`}>
              {isMine ? 'You' : message.sender_name}
            </span>
            <span
              className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                message.sender_role === 'admin'
                  ? 'bg-amber-400/20 text-amber-200'
                  : isMine
                    ? 'bg-white/15 text-white/90'
                    : 'bg-slate-800 text-slate-300'
              }`}
            >
              {message.sender_role}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onReply(message)}
            title="Reply"
            className={`rounded p-1 transition ${
              isMine ? 'text-indigo-200 hover:bg-white/15' : 'text-slate-500 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <Reply className="h-3.5 w-3.5" />
          </button>
        </div>

        {message.reply_preview && (
          <div
            className={`mb-2 rounded-lg border-l-2 px-2.5 py-1.5 text-[11px] ${
              isMine
                ? 'border-indigo-200 bg-indigo-700/50 text-indigo-100'
                : 'border-sky-400 bg-slate-800/80 text-slate-300'
            }`}
          >
            <span className="font-semibold">{message.reply_sender_name ?? 'Message'}: </span>
            <span className="opacity-90">{message.reply_preview}</span>
          </div>
        )}

        {message.body && (
          <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{message.body}</p>
        )}

        {message.attachments.length > 0 && (
          <div className="mt-2 space-y-2">
            {message.attachments.map((att) => (
              <AttachmentCard key={att.id} att={att} isMine={isMine} />
            ))}
          </div>
        )}

        <div
          className={`mt-1.5 flex items-center justify-end gap-1.5 text-[10px] ${
            isMine ? 'text-indigo-100/80' : 'text-slate-500'
          }`}
        >
          <span>{formatTime(message.created_at)}</span>
          {isMine && (
            <span className="inline-flex items-center gap-0.5 font-medium text-emerald-200">
              Sent <Check className="h-3 w-3" />
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
