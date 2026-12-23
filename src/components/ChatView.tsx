import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowUp,
  Clock,
  FileText,
  Film,
  Image as ImageIcon,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { detectFileKind, formatBytes, validateAttachmentFile } from '../lib/format';
import type { ChatMessage } from '../types';
import { MessageBubble } from './MessageBubble';

export function ChatView() {
  const {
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

  return (
    <div className="flex h-full flex-col bg-black">
      {/* Message List */}
      <div className="scroll-smooth-touch min-h-0 flex-1 space-y-2.5 overflow-y-auto px-3.5 py-4">
        <div className="mx-auto flex max-w-2xl flex-col space-y-2.5">
          {messages.length === 0 && uploadQueue.length === 0 && (
            <div className="flex flex-col items-center justify-center py-24 text-center">
              <p className="text-sm font-medium text-zinc-500">No messages</p>
            </div>
          )}

          {messages.map((msg) => (
            <MessageBubble key={msg.id} message={msg} onReply={setReplyTo} />
          ))}

          {/* Queued / Uploading Items */}
          {uploadQueue.map((item) => (
            <div key={item.id} className="flex justify-end">
              <div className="w-[82%] max-w-xs rounded-[20px] rounded-br-[6px] border border-white/10 bg-[#1c1c1e] px-3.5 py-2.5">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1 font-medium text-zinc-300">
                    {item.status === 'failed' ? (
                      <>
                        <AlertCircle className="h-3.5 w-3.5 text-rose-400" />
                        Failed
                      </>
                    ) : item.status === 'uploading' ? (
                      <>
                        <Clock className="h-3.5 w-3.5 text-[#0a84ff]" />
                        Uploading {item.progress}%
                      </>
                    ) : (
                      <>
                        <Clock className="h-3.5 w-3.5 text-zinc-400" />
                        {online ? 'Queued' : 'Waiting for signal'}
                      </>
                    )}
                  </span>

                  <div className="flex items-center gap-1">
                    {item.status === 'failed' && (
                      <button
                        type="button"
                        onClick={() => retryQueuedItem(item.id)}
                        className="rounded-full p-1 text-zinc-300 hover:bg-white/10"
                      >
                        <RotateCcw className="h-3 w-3" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void discardQueuedItem(item.id)}
                      className="rounded-full p-1 text-zinc-500 hover:text-rose-400"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                {item.body && <p className="mt-1 text-[13px] text-white">{item.body}</p>}
                {item.files.length > 0 && (
                  <p className="mt-0.5 truncate text-[11px] text-zinc-500">
                    {item.files.length} attachment{item.files.length === 1 ? '' : 's'}
                  </p>
                )}

                {item.status === 'uploading' && (
                  <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full bg-[#0a84ff] transition-all"
                      style={{ width: `${item.progress}%` }}
                    />
                  </div>
                )}

                {item.error && <p className="mt-1 text-[10px] text-rose-400">{item.error}</p>}
              </div>
            </div>
          ))}

          <div ref={bottomRef} />
        </div>
      </div>

      {/* Minimal Apple-style Composer */}
      <form
        onSubmit={handleSend}
        className="shrink-0 border-t border-white/[0.08] bg-black/90 px-3 py-2.5 backdrop-blur-xl"
      >
        <div className="mx-auto max-w-2xl">
          {replyTo && (
            <div className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-[#1c1c1e] px-3 py-1.5 text-xs">
              <div className="min-w-0 truncate text-zinc-300">
                <span className="font-medium text-white">{replyTo.sender_name}: </span>
                <span className="text-zinc-400">
                  {replyTo.body || `${replyTo.attachments.length} file(s)`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setReplyTo(null)}
                className="shrink-0 text-zinc-500 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {fileError && (
            <div className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-rose-500/15 px-3 py-1.5 text-[11px] text-rose-300">
              <span>{fileError}</span>
              <button type="button" onClick={() => setFileError(null)}>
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
                    className="flex shrink-0 items-center gap-2 rounded-xl border border-white/10 bg-[#1c1c1e] px-2.5 py-1.5"
                  >
                    <Icon className="h-3.5 w-3.5 text-[#0a84ff]" />
                    <div className="max-w-[130px]">
                      <p className="truncate text-[11px] font-medium text-white">{file.name}</p>
                      <p className="text-[10px] text-zinc-500">{formatBytes(file.size)}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeSelectedFile(idx)}
                      className="text-zinc-500 hover:text-rose-400"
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
              aria-label="Attach files"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#1c1c1e] text-zinc-300 transition hover:bg-zinc-800 hover:text-white"
            >
              <Plus className="h-5 w-5" />
            </button>

            <div className="flex flex-1 items-end rounded-[22px] border border-white/[0.1] bg-[#141416] pl-4 pr-1.5 py-1">
              <textarea
                rows={1}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Message"
                className="max-h-28 min-h-[32px] flex-1 resize-none bg-transparent py-1.5 text-[14px] text-white placeholder-zinc-500 outline-none"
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
                aria-label="Send"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0a84ff] text-white transition hover:bg-blue-400 disabled:bg-zinc-800 disabled:text-zinc-500"
              >
                <ArrowUp className="h-4 w-4" strokeWidth={2.5} />
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
