import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  Clock,
  FileText,
  Film,
  Image as ImageIcon,
  Paperclip,
  RotateCcw,
  Send,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { detectFileKind, formatBytes, validateAttachmentFile } from '../lib/format';
import type { ChatMessage } from '../types';
import { MessageBubble } from './MessageBubble';

export function ChatView() {
  const {
    session,
    messages,
    uploadQueue,
    online,
    sendMessage,
    retryQueuedItem,
    discardQueuedItem,
  } = useApp();

  const [text, setText] = useState('');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, uploadQueue.length]);

  const handleFilePick = (e: ChangeEvent<HTMLInputElement>) => {
    setFileError(null);
    const list = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (list.length === 0) return;

    const valid: File[] = [];
    const errors: string[] = [];

    for (const file of list) {
      const err = validateAttachmentFile(file);
      if (err) errors.push(err);
      else valid.push(file);
    }

    if (errors.length > 0) setFileError(errors.join(' '));
    if (valid.length > 0) setSelectedFiles((prev) => [...prev, ...valid]);
  };

  const removeSelectedFile = (idx: number) => {
    setSelectedFiles((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim() && selectedFiles.length === 0) return;
    setFileError(null);

    const bodyToSend = text;
    const filesToSend = selectedFiles;
    const replyTarget = replyTo;

    setText('');
    setSelectedFiles([]);
    setReplyTo(null);

    await sendMessage({ body: bodyToSend, files: filesToSend, replyTo: replyTarget });
  };

  const isEmployee = session?.user.role === 'employee';

  return (
    <div className="flex h-full flex-col">
      {/* Privacy / Session Status Banner */}
      <div className="shrink-0 border-b border-slate-800/70 bg-slate-900/60 px-4 py-2 text-[11px] text-slate-400">
        {isEmployee ? (
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-sky-300">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              Active session only — tapping Logout clears all messages for your next login.
            </span>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-indigo-300">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              Shared Group • All history &amp; files are permanently saved on this admin device.
            </span>
          </div>
        )}
      </div>

      {/* Message List */}
      <div className="scroll-smooth-touch min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {messages.length === 0 && uploadQueue.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center px-6 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-slate-500">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <p className="text-sm font-medium text-slate-300">
              {isEmployee ? 'Fresh Blank Session' : 'No messages yet'}
            </p>
            <p className="mt-1 max-w-xs text-xs text-slate-500">
              {isEmployee
                ? 'Previous login messages are hidden. Send a text, photo, video, or PDF (up to 10 MB each) to the group.'
                : 'Messages sent by employees and admins will appear here and save automatically to your device.'}
            </p>
          </div>
        )}

        {messages.map((msg) => (
          <MessageBubble key={msg.id} message={msg} onReply={setReplyTo} />
        ))}

        {/* Local Queued / Uploading Items */}
        {uploadQueue.map((item) => (
          <div key={item.id} className="flex justify-end">
            <div className="w-[85%] max-w-sm rounded-2xl rounded-br-md border border-amber-400/30 bg-slate-900 px-3.5 py-2.5 shadow-md">
              <div className="mb-1 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-300">
                  {item.status === 'failed' ? (
                    <>
                      <AlertCircle className="h-3.5 w-3.5 text-rose-400" />
                      <span className="text-rose-300">Upload Failed</span>
                    </>
                  ) : item.status === 'uploading' ? (
                    <>
                      <Clock className="h-3.5 w-3.5 animate-pulse" />
                      Uploading {item.progress}%
                    </>
                  ) : (
                    <>
                      <Clock className="h-3.5 w-3.5" />
                      {online ? 'Queued…' : 'Queued (waiting for signal)'}
                    </>
                  )}
                </span>

                <div className="flex items-center gap-1">
                  {item.status === 'failed' && (
                    <button
                      type="button"
                      onClick={() => retryQueuedItem(item.id)}
                      title="Retry"
                      className="rounded p-1 text-amber-300 hover:bg-slate-800"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void discardQueuedItem(item.id)}
                    title="Discard"
                    className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {item.body && <p className="text-xs text-slate-200">{item.body}</p>}
              {item.files.length > 0 && (
                <p className="mt-1 text-[11px] text-slate-400">
                  {item.files.length} file(s): {item.files.map((f) => f.name).join(', ')}
                </p>
              )}

              {item.status === 'uploading' && (
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full bg-indigo-500 transition-all"
                    style={{ width: `${item.progress}%` }}
                  />
                </div>
              )}

              {item.error && <p className="mt-1 text-[10px] text-rose-400">{item.error}</p>}
              <p className="mt-1 text-[10px] text-amber-200/80">
                Hold on before logging out until this shows Sent ✓
              </p>
            </div>
          </div>
        ))}

        <div ref={bottomRef} />
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSend}
        className="shrink-0 border-t border-slate-800/80 bg-slate-900/95 px-3 py-2.5 backdrop-blur"
      >
        {replyTo && (
          <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border-l-2 border-indigo-400 bg-slate-800/80 px-3 py-1.5 text-xs">
            <div className="min-w-0">
              <span className="font-semibold text-indigo-300">Replying to {replyTo.sender_name}: </span>
              <span className="truncate text-slate-300">
                {replyTo.body || `${replyTo.attachments.length} attachment(s)`}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setReplyTo(null)}
              className="shrink-0 text-slate-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {fileError && (
          <div className="mb-2 flex items-start justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-200">
            <span>{fileError}</span>
            <button type="button" onClick={() => setFileError(null)} className="shrink-0">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {selectedFiles.length > 0 && (
          <div className="mb-2 flex gap-2 overflow-x-auto pb-1">
            {selectedFiles.map((file, idx) => {
              const kind = detectFileKind(file.type || '', file.name);
              const Icon = kind === 'photo' ? ImageIcon : kind === 'video' ? Film : FileText;
              return (
                <div
                  key={`${file.name}-${idx}`}
                  className="flex shrink-0 items-center gap-2 rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-1.5"
                >
                  <Icon className="h-4 w-4 text-indigo-400" />
                  <div className="max-w-[140px]">
                    <p className="truncate text-[11px] font-medium text-white">{file.name}</p>
                    <p className="text-[10px] text-slate-400">{formatBytes(file.size)}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeSelectedFile(idx)}
                    className="text-slate-400 hover:text-rose-400"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        <div className="flex items-end gap-2">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*,video/*,application/pdf,.pdf"
            onChange={handleFilePick}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Attach photos, videos, or PDFs (up to 10 MB each)"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-slate-800 text-slate-200 hover:border-indigo-500 hover:text-white"
          >
            <Paperclip className="h-4 w-4" />
          </button>

          <textarea
            rows={1}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Message everyone (text, photo, video, PDF ≤10 MB)…"
            className="max-h-28 min-h-[40px] flex-1 resize-none rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-indigo-500"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleSend(e);
              }
            }}
          />

          <button
            type="submit"
            disabled={!text.trim() && selectedFiles.length === 0}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-lg shadow-indigo-600/20 hover:bg-indigo-500 disabled:opacity-40"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </form>
    </div>
  );
}
