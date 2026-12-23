import { useEffect, useState } from 'react';
import {
  Check,
  CloudOff,
  Download,
  FileText,
  Film,
  Image as ImageIcon,
  Reply,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatBytes, formatTime } from '../lib/format';
import { exportBlobToPhone } from '../lib/nativeStorage';
import type { AttachmentItem, ChatMessage } from '../types';

function AttachmentCard({ att, isMine }: { att: AttachmentItem; isMine: boolean }) {
  const { session, ensureAttachmentLocal, showToast } = useApp();
  const isAdmin = session?.user.role === 'admin';
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let url: string | null = null;
    let active = true;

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
        showToast(att.cloud_purged ? 'Freed from cloud.' : 'Unavailable offline.');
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
      className={`overflow-hidden rounded-xl ${
        isMine ? 'bg-black/20' : 'bg-black/40 border border-white/[0.06]'
      }`}
    >
      {att.file_kind === 'photo' && previewUrl && (
        <button
          type="button"
          onClick={() => void handleOpenOrSave()}
          className="block w-full overflow-hidden bg-black"
        >
          <img
            src={previewUrl}
            alt={att.file_name}
            className="max-h-52 w-full object-cover"
          />
        </button>
      )}

      <div className="flex items-center justify-between gap-2.5 px-2.5 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <Icon className="h-4 w-4 shrink-0 opacity-80" />
          <div className="min-w-0">
            <p className="truncate text-xs font-medium">{att.file_name}</p>
            <p className="flex items-center gap-1.5 text-[10px] opacity-65">
              <span>{formatBytes(att.size_bytes)}</span>
              {isAdmin && att.cloud_purged && (
                <span className="inline-flex items-center gap-0.5">
                  <CloudOff className="h-2.5 w-2.5" /> Freed
                </span>
              )}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleOpenOrSave()}
          disabled={busy || (att.cloud_purged && !att.saved_locally)}
          title="Save"
          className="shrink-0 rounded-full bg-white/10 p-1.5 hover:bg-white/20 disabled:opacity-35"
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
    <div className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
      {!isMine && (
        <span className="mb-1 ml-2 text-[11px] font-medium text-zinc-500">
          {message.sender_name}
          {message.sender_role === 'admin' ? ' · Admin' : ''}
        </span>
      )}

      <div
        className={`group relative max-w-[82%] rounded-[20px] px-3.5 py-2.5 sm:max-w-[68%] ${
          isMine
            ? 'rounded-br-[6px] bg-[#0a84ff] text-white'
            : 'rounded-bl-[6px] border border-white/[0.06] bg-[#1c1c1e] text-[#f5f5f7]'
        }`}
      >
        {message.reply_preview && (
          <div
            className={`mb-1.5 rounded-lg border-l-2 px-2 py-1 text-[11px] ${
              isMine ? 'border-white/60 bg-black/15 text-white/90' : 'border-zinc-500 bg-white/[0.05] text-zinc-400'
            }`}
          >
            <span className="font-medium">{message.reply_sender_name ?? ''}: </span>
            <span className="line-clamp-1">{message.reply_preview}</span>
          </div>
        )}

        {message.body && (
          <p className="whitespace-pre-wrap break-words text-[14px] leading-[1.38]">{message.body}</p>
        )}

        {message.attachments.length > 0 && (
          <div className={`${message.body ? 'mt-2' : ''} space-y-1.5`}>
            {message.attachments.map((att) => (
              <AttachmentCard key={att.id} att={att} isMine={isMine} />
            ))}
          </div>
        )}

        <div className="mt-1 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => onReply(message)}
            aria-label="Reply"
            className="opacity-45 transition hover:opacity-100"
          >
            <Reply className="h-3 w-3" />
          </button>
          <span className={`text-[10px] ${isMine ? 'text-white/75' : 'text-zinc-500'}`}>
            {formatTime(message.created_at)}
          </span>
          {isMine && <Check className="h-3 w-3 text-white/90" />}
        </div>
      </div>
    </div>
  );
}
