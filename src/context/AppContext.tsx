import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { IS_LIVE_MODE, STORAGE_KEYS } from '../config';
import { hashSecret, randomId, randomSalt } from '../lib/crypto';
import {
  clearAllGroupMessages,
  downloadAttachmentBlob,
  ensureDemoSeeded,
  fetchMessages,
  fetchTeamMembers,
  freeAttachmentFromCloud,
  isEffectivelyOffline,
  loginWithIdPassword,
  logoutRemote,
  recordAdminDownloadReceipt,
  uploadQueuedMessage,
} from '../lib/dataService';
import { detectFileKind } from '../lib/format';
import { idbDelete, idbGetAll, idbPut, idbPutMany } from '../lib/idb';
import {
  clearAllAdminLocalStorage,
  hasAdminLocalFile,
  isBiometricAvailable,
  readAdminLocalFile,
  saveAdminLocalFile,
  verifyBiometric,
} from '../lib/nativeStorage';
import { supabase } from '../lib/supabase';
import type {
  AppLockConfig,
  AppTab,
  AttachmentItem,
  AuthSessionState,
  ChatMessage,
  QueuedMessage,
  UserProfile,
} from '../types';

interface SendMessageInput {
  body: string;
  files: File[];
  replyTo?: ChatMessage | null;
}

interface AppContextValue {
  booting: boolean;
  isLiveMode: boolean;
  session: AuthSessionState | null;
  activeTab: AppTab;
  setActiveTab: (tab: AppTab) => void;
  messages: ChatMessage[];
  uploadQueue: QueuedMessage[];
  teamMembers: UserProfile[];
  activeAdmins: UserProfile[];
  online: boolean;
  simulatedOffline: boolean;
  setSimulatedOffline: (val: boolean) => void;
  syncingAdminFiles: boolean;
  pendingSyncCount: number;
  lastError: string | null;
  clearError: () => void;
  toast: string | null;
  showToast: (msg: string) => void;
  // Lock
  lockConfig: AppLockConfig | null;
  isLocked: boolean;
  biometricSupported: boolean;
  unlockWithPin: (pin: string) => Promise<boolean>;
  unlockWithBiometric: () => Promise<boolean>;
  configureAppLock: (pin: string, biometricEnabled: boolean, lockOnVaultOpen: boolean) => Promise<void>;
  disableAppLock: () => void;
  lockNow: () => void;
  // Actions
  login: (loginId: string, password: string) => Promise<void>;
  requestLogout: () => { canLogoutCleanly: boolean; pendingCount: number };
  confirmLogout: () => Promise<void>;
  sendMessage: (input: SendMessageInput) => Promise<void>;
  retryQueuedItem: (queueId: string) => void;
  discardQueuedItem: (queueId: string) => Promise<void>;
  refreshAll: () => Promise<void>;
  refreshTeam: () => Promise<void>;
  ensureAttachmentLocal: (att: AttachmentItem) => Promise<Blob | null>;
  confirmFreeCloudSpace: (att: AttachmentItem) => Promise<void>;
  confirmFreeCloudSpaceMany: (atts: AttachmentItem[]) => Promise<{ freed: number; failed: number }>;
  clearGroupChat: (purgeCloudFiles?: boolean) => Promise<void>;
  clearLocalDeviceCache: () => Promise<void>;
  resetVaultCompletely: () => Promise<void>;
  cloudBytesUsed: number;
}

const AppContext = createContext<AppContextValue | null>(null);

function loadStoredSession(): AuthSessionState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.authSession);
    if (!raw) return null;
    return JSON.parse(raw) as AuthSessionState;
  } catch {
    return null;
  }
}

function loadLockConfig(): AppLockConfig | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.appLock);
    if (!raw) return null;
    return JSON.parse(raw) as AppLockConfig;
  } catch {
    return null;
  }
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [booting, setBooting] = useState(true);
  const [session, setSession] = useState<AuthSessionState | null>(() => loadStoredSession());
  const [activeTab, setActiveTabState] = useState<AppTab>('chat');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [uploadQueue, setUploadQueue] = useState<QueuedMessage[]>([]);
  const [teamMembers, setTeamMembers] = useState<UserProfile[]>([]);
  const [online, setOnline] = useState<boolean>(() => navigator.onLine);
  const [simulatedOffline, setSimulatedOfflineState] = useState<boolean>(
    () => !IS_LIVE_MODE && localStorage.getItem(STORAGE_KEYS.simulatedOffline) === '1'
  );
  const [syncingAdminFiles, setSyncingAdminFiles] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [lockConfig, setLockConfig] = useState<AppLockConfig | null>(() => loadLockConfig());
  const [isLocked, setIsLocked] = useState<boolean>(() => {
    const s = loadStoredSession();
    const lc = loadLockConfig();
    return Boolean(s?.user.role === 'admin' && lc?.enabled);
  });
  const [biometricSupported, setBiometricSupported] = useState(false);

  const workerBusyRef = useRef(false);
  const syncingRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const clearError = useCallback(() => setLastError(null), []);

  const setSimulatedOffline = useCallback(
    (val: boolean) => {
      setSimulatedOfflineState(val);
      localStorage.setItem(STORAGE_KEYS.simulatedOffline, val ? '1' : '0');
      showToast(val ? 'Offline mode enabled (testing queue)' : 'Back online — resuming uploads');
    },
    [showToast]
  );

  // Boot: seed demo data if needed, detect biometrics, restore local admin archive immediately
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await ensureDemoSeeded();
        const bio = await isBiometricAvailable();
        if (active) setBiometricSupported(bio);

        const queue = await idbGetAll<QueuedMessage>('upload_queue');
        if (active) {
          setUploadQueue(queue.map((q) => (q.status === 'uploading' ? { ...q, status: 'queued' } : q)));
        }

        const storedSession = loadStoredSession();
        if (storedSession?.user.role === 'admin') {
          const cached = await idbGetAll<ChatMessage>('admin_messages');
          cached.sort((a, b) => a.created_at.localeCompare(b.created_at));
          if (active && cached.length > 0) setMessages(cached);
        }
      } finally {
        if (active) setBooting(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Track browser online / offline events
  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const refreshTeam = useCallback(async () => {
    if (!session) return;
    try {
      const list = await fetchTeamMembers();
      setTeamMembers(list);
    } catch {
      // keep existing cached roster when offline
    }
  }, [session]);

  const syncAdminArchiveFiles = useCallback(
    async (msgs: ChatMessage[], currentUser: UserProfile) => {
      if (currentUser.role !== 'admin' || isEffectivelyOffline() || syncingRef.current) return;
      syncingRef.current = true;
      setSyncingAdminFiles(true);
      let newlySaved = 0;

      try {
        for (const msg of msgs) {
          for (const att of msg.attachments) {
            if (att.cloud_purged) continue;
            const exists = await hasAdminLocalFile(att.id);
            if (exists) {
              // Ensure server knows this admin already saved a copy
              if (!att.downloads.some((d) => d.admin_id === currentUser.id)) {
                await recordAdminDownloadReceipt(att, currentUser).catch(() => undefined);
              }
              continue;
            }
            try {
              const blob = await downloadAttachmentBlob(att);
              if (blob) {
                await saveAdminLocalFile(att.id, att.file_name, att.mime_type, blob);
                await recordAdminDownloadReceipt(att, currentUser);
                newlySaved++;
              }
            } catch {
              // Retry on next sync pass
            }
          }
        }
        if (newlySaved > 0) {
          const fresh = await fetchMessages(currentUser, null);
          setMessages(fresh);
          await idbPutMany('admin_messages', fresh);
          showToast(`Saved ${newlySaved} new file${newlySaved > 1 ? 's' : ''} to this device`);
        }
      } finally {
        syncingRef.current = false;
        setSyncingAdminFiles(false);
      }
    },
    [showToast]
  );

  const refreshAll = useCallback(async () => {
    if (!session) return;
    try {
      if (isEffectivelyOffline()) {
        if (session.user.role === 'admin') {
          const cached = await idbGetAll<ChatMessage>('admin_messages');
          cached.sort((a, b) => a.created_at.localeCompare(b.created_at));
          setMessages(cached);
        }
        return;
      }

      const [fetchedMessages, roster] = await Promise.all([
        fetchMessages(session.user, session.sessionStartedAt),
        fetchTeamMembers().catch(() => teamMembers),
      ]);
      setMessages(fetchedMessages);
      if (roster.length > 0) setTeamMembers(roster);

      if (session.user.role === 'admin') {
        await idbPutMany('admin_messages', fetchedMessages);
        void syncAdminArchiveFiles(fetchedMessages, session.user);
      }
    } catch (err) {
      setLastError(err instanceof Error ? err.message : 'Unable to sync messages.');
    }
  }, [session, syncAdminArchiveFiles, teamMembers]);

  // Initial fetch & realtime subscription when session changes
  useEffect(() => {
    if (!session || booting) return;
    void refreshAll();

    if (IS_LIVE_MODE && supabase) {
      const client = supabase;
      const channel = client
        .channel(`aelios-sync-${session.user.id}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, () => {
          void refreshAll();
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'attachments' }, () => {
          void refreshAll();
        })
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'attachment_downloads' },
          () => {
            if (session.user.role === 'admin') void refreshAll();
          }
        )
        .subscribe();

      return () => {
        void client.removeChannel(channel);
      };
    }

    // In Demo mode, poll lightly so cross-tab tests stay live
    const timer = window.setInterval(() => {
      void refreshAll();
    }, 5000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.user.id, session?.sessionStartedAt, booting]);

  // Process offline upload queue automatically whenever online & items queued
  const processQueue = useCallback(async () => {
    if (!session || workerBusyRef.current || isEffectivelyOffline()) return;
    const allQueued = await idbGetAll<QueuedMessage>('upload_queue');
    const next = allQueued
      .filter((q) => q.owner_id === session.user.id && q.status === 'queued')
      .sort((a, b) => a.created_at.localeCompare(b.created_at))[0];

    if (!next) return;
    workerBusyRef.current = true;

    const markUploading: QueuedMessage = { ...next, status: 'uploading', progress: 5, error: undefined };
    await idbPut('upload_queue', markUploading);
    setUploadQueue((prev) => prev.map((q) => (q.id === next.id ? markUploading : q)));

    try {
      const sentMessage = await uploadQueuedMessage(markUploading, (percent) => {
        setUploadQueue((prev) =>
          prev.map((q) => (q.id === next.id ? { ...q, progress: percent, status: 'uploading' } : q))
        );
      });

      await idbDelete('upload_queue', next.id);
      setUploadQueue((prev) => prev.filter((q) => q.id !== next.id));
      setMessages((prev) => {
        const exists = prev.some((m) => m.id === sentMessage.id);
        const nextList = exists
          ? prev.map((m) => (m.id === sentMessage.id ? sentMessage : m))
          : [...prev, sentMessage];
        nextList.sort((a, b) => a.created_at.localeCompare(b.created_at));
        return nextList;
      });
      if (session.user.role === 'admin') {
        await idbPut('admin_messages', sentMessage);
      }
      showToast('Sent ✓');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upload failed.';
      const failed: QueuedMessage = {
        ...markUploading,
        status: isEffectivelyOffline() ? 'queued' : 'failed',
        error: msg,
        retries: next.retries + 1,
      };
      await idbPut('upload_queue', failed);
      setUploadQueue((prev) => prev.map((q) => (q.id === next.id ? failed : q)));
    } finally {
      workerBusyRef.current = false;
    }
  }, [session, showToast]);

  useEffect(() => {
    if (!session || !online || simulatedOffline) return;
    const hasQueued = uploadQueue.some((q) => q.owner_id === session.user.id && q.status === 'queued');
    if (hasQueued) {
      void processQueue();
    }
  }, [online, simulatedOffline, uploadQueue, session, processQueue]);

  // Tab switch respecting optional Vault lock
  const setActiveTab = useCallback(
    (tab: AppTab) => {
      if (
        tab === 'vault' &&
        session?.user.role === 'admin' &&
        lockConfig?.enabled &&
        lockConfig.lockOnVaultOpen
      ) {
        setIsLocked(true);
      }
      setActiveTabState(tab);
    },
    [lockConfig, session?.user.role]
  );

  const login = useCallback(
    async (loginId: string, password: string) => {
      setLastError(null);
      const { user, sessionStartedAt } = await loginWithIdPassword(loginId, password);
      const nextSession: AuthSessionState = {
        user,
        sessionStartedAt,
        mode: IS_LIVE_MODE ? 'live' : 'demo',
      };
      localStorage.setItem(STORAGE_KEYS.authSession, JSON.stringify(nextSession));
      setSession(nextSession);
      setActiveTabState('chat');

      if (user.role === 'admin') {
        // Immediately restore permanent local admin archive (even offline!)
        const cached = await idbGetAll<ChatMessage>('admin_messages');
        cached.sort((a, b) => a.created_at.localeCompare(b.created_at));
        setMessages(cached);
        setIsLocked(Boolean(lockConfig?.enabled));
      } else {
        // Fresh employee login => blank slate immediately!
        setMessages([]);
        setIsLocked(false);
      }

      showToast(`Signed in as ${user.display_name}`);
    },
    [lockConfig?.enabled, showToast]
  );

  const myQueue = useMemo(
    () => (session ? uploadQueue.filter((q) => q.owner_id === session.user.id) : []),
    [uploadQueue, session]
  );

  const requestLogout = useCallback(() => {
    const pendingCount = myQueue.length;
    return { canLogoutCleanly: pendingCount === 0, pendingCount };
  }, [myQueue.length]);

  const confirmLogout = useCallback(async () => {
    if (!session) return;
    const role = session.user.role;
    await logoutRemote(role);

    // Clear ONLY active auth session. Admin device archive in IndexedDB/Filesystem stays intact!
    localStorage.removeItem(STORAGE_KEYS.authSession);
    setSession(null);
    setMessages([]);
    setTeamMembers([]);
    setActiveTabState('chat');
    setIsLocked(false);
    setLastError(null);

    if (role === 'employee') {
      showToast('Logged out — session cleared for privacy');
    } else {
      showToast('Logged out — archive safely kept on this device');
    }
  }, [session, showToast]);

  const sendMessage = useCallback(
    async ({ body, files, replyTo }: SendMessageInput) => {
      if (!session) return;
      const trimmed = body.trim();
      if (!trimmed && files.length === 0) return;

      const queued: QueuedMessage = {
        id: randomId(),
        owner_id: session.user.id,
        owner_login_id: session.user.login_id,
        owner_name: session.user.display_name,
        owner_role: session.user.role,
        body: trimmed,
        reply_to_id: replyTo?.id ?? null,
        reply_preview: replyTo ? (replyTo.body || `${replyTo.attachments.length} attachment(s)`).slice(0, 90) : null,
        reply_sender_name: replyTo?.sender_name ?? null,
        files: files.map((file) => ({
          id: randomId(),
          name: file.name,
          mime_type: file.type || 'application/octet-stream',
          file_kind: detectFileKind(file.type || '', file.name),
          size_bytes: file.size,
          blob: file,
        })),
        created_at: new Date().toISOString(),
        status: 'queued',
        progress: 0,
        retries: 0,
      };

      await idbPut('upload_queue', queued);
      setUploadQueue((prev) => [...prev, queued]);
      if (isEffectivelyOffline()) {
        showToast('Queued safely — will upload when signal returns');
      }
    },
    [session, showToast]
  );

  const retryQueuedItem = useCallback((queueId: string) => {
    setUploadQueue((prev) => {
      const next = prev.map((q) => {
        if (q.id !== queueId) return q;
        const updated: QueuedMessage = { ...q, status: 'queued', error: undefined };
        void idbPut('upload_queue', updated);
        return updated;
      });
      return next;
    });
  }, []);

  const discardQueuedItem = useCallback(async (queueId: string) => {
    await idbDelete('upload_queue', queueId);
    setUploadQueue((prev) => prev.filter((q) => q.id !== queueId));
  }, []);

  const ensureAttachmentLocal = useCallback(
    async (att: AttachmentItem): Promise<Blob | null> => {
      if (session?.user.role === 'admin') {
        const local = await readAdminLocalFile(att.id, att.file_name, att.mime_type);
        if (local) return local;
      }

      if (att.cloud_purged) return null;

      const downloaded = await downloadAttachmentBlob(att);
      if (downloaded && session?.user.role === 'admin') {
        await saveAdminLocalFile(att.id, att.file_name, att.mime_type, downloaded);
        await recordAdminDownloadReceipt(att, session.user);
        setMessages((prev) => {
          const updated = prev.map((m) =>
            m.id === att.message_id
              ? {
                  ...m,
                  attachments: m.attachments.map((a) => {
                    if (a.id !== att.id) return a;
                    const already = a.downloads.some((d) => d.admin_id === session.user.id);
                    return {
                      ...a,
                      saved_locally: true,
                      downloads: already
                        ? a.downloads
                        : [
                            ...a.downloads,
                            {
                              attachment_id: att.id,
                              admin_id: session.user.id,
                              admin_login_id: session.user.login_id,
                              admin_name: session.user.display_name,
                              downloaded_at: new Date().toISOString(),
                            },
                          ],
                    };
                  }),
                }
              : m
          );
          void idbPutMany('admin_messages', updated);
          return updated;
        });
      }
      return downloaded;
    },
    [session]
  );

  const confirmFreeCloudSpace = useCallback(
    async (att: AttachmentItem) => {
      if (!session || session.user.role !== 'admin') return;
      // Always make sure this admin has a local copy before deleting from cloud!
      const local = await readAdminLocalFile(att.id, att.file_name, att.mime_type);
      if (!local) {
        const blob = await downloadAttachmentBlob(att);
        if (!blob) throw new Error('Could not save a local copy before clearing from cloud.');
        await saveAdminLocalFile(att.id, att.file_name, att.mime_type, blob);
        await recordAdminDownloadReceipt(att, session.user);
      }

      await freeAttachmentFromCloud(att, session.user);
      await refreshAll();
      showToast('Cloud space freed — local copy kept safely');
    },
    [refreshAll, session, showToast]
  );

  const confirmFreeCloudSpaceMany = useCallback(
    async (atts: AttachmentItem[]) => {
      if (!session || session.user.role !== 'admin') return { freed: 0, failed: 0 };
      let freed = 0;
      let failed = 0;
      for (const att of atts) {
        if (att.cloud_purged) continue;
        try {
          const local = await readAdminLocalFile(att.id, att.file_name, att.mime_type);
          if (!local) {
            const blob = await downloadAttachmentBlob(att);
            if (!blob) throw new Error('Missing local copy');
            await saveAdminLocalFile(att.id, att.file_name, att.mime_type, blob);
            await recordAdminDownloadReceipt(att, session.user);
          }
          await freeAttachmentFromCloud(att, session.user);
          freed++;
        } catch {
          failed++;
        }
      }
      if (freed > 0) await refreshAll();
      if (failed === 0) {
        showToast(`Freed ${freed} file${freed === 1 ? '' : 's'} from cloud — local copies kept`);
      } else {
        showToast(`Freed ${freed}, ${failed} failed (retry later)`);
      }
      return { freed, failed };
    },
    [refreshAll, session, showToast]
  );

  const clearGroupChat = useCallback(
    async (purgeCloudFiles = true) => {
      if (!session || session.user.role !== 'admin') return;
      await clearAllGroupMessages(messages, purgeCloudFiles);
      await clearAllAdminLocalStorage(true);
      setMessages([]);
      showToast('Group chat cleared');
    },
    [messages, session, showToast]
  );

  const clearLocalDeviceCache = useCallback(async () => {
    if (!session || session.user.role !== 'admin') return;
    await clearAllAdminLocalStorage(false);
    setMessages((prev) =>
      prev.map((m) => ({
        ...m,
        attachments: m.attachments.map((a) => ({ ...a, saved_locally: false })),
      }))
    );
    showToast('Device cache cleared');
  }, [session, showToast]);

  const resetVaultCompletely = useCallback(async () => {
    if (!session || session.user.role !== 'admin') return;
    await clearAllGroupMessages(messages, true);
    await clearAllAdminLocalStorage(true);
    setMessages([]);
    showToast('Vault reset complete');
  }, [messages, session, showToast]);

  const unlockWithPin = useCallback(
    async (pin: string) => {
      if (!lockConfig) return true;
      const hash = await hashSecret(pin, lockConfig.salt);
      if (hash === lockConfig.pinHash) {
        setIsLocked(false);
        return true;
      }
      return false;
    },
    [lockConfig]
  );

  const unlockWithBiometric = useCallback(async () => {
    const ok = await verifyBiometric('Unlock AELIOS Admin');
    if (ok) setIsLocked(false);
    return ok;
  }, []);

  const configureAppLock = useCallback(
    async (pin: string, biometricEnabled: boolean, lockOnVaultOpen: boolean) => {
      const salt = randomSalt();
      const pinHash = await hashSecret(pin, salt);
      const next: AppLockConfig = {
        enabled: true,
        pinHash,
        salt,
        biometricEnabled,
        lockOnVaultOpen,
      };
      localStorage.setItem(STORAGE_KEYS.appLock, JSON.stringify(next));
      setLockConfig(next);
      showToast('Admin App Lock enabled');
    },
    [showToast]
  );

  const disableAppLock = useCallback(() => {
    localStorage.removeItem(STORAGE_KEYS.appLock);
    setLockConfig(null);
    setIsLocked(false);
    showToast('Admin App Lock disabled');
  }, [showToast]);

  const lockNow = useCallback(() => {
    if (lockConfig?.enabled) setIsLocked(true);
  }, [lockConfig?.enabled]);

  const activeAdmins = useMemo(
    () => teamMembers.filter((m) => m.role === 'admin' && m.active),
    [teamMembers]
  );

  const pendingSyncCount = useMemo(() => {
    if (session?.user.role !== 'admin') return 0;
    let count = 0;
    for (const m of messages) {
      for (const a of m.attachments) {
        if (!a.cloud_purged && !a.saved_locally) count++;
      }
    }
    return count;
  }, [messages, session?.user.role]);

  const cloudBytesUsed = useMemo(() => {
    let total = 0;
    for (const m of messages) {
      for (const a of m.attachments) {
        if (!a.cloud_purged) total += a.size_bytes;
      }
    }
    return total;
  }, [messages]);

  const value: AppContextValue = {
    booting,
    isLiveMode: IS_LIVE_MODE,
    session,
    activeTab,
    setActiveTab,
    messages,
    uploadQueue: myQueue,
    teamMembers,
    activeAdmins,
    online: online && !simulatedOffline,
    simulatedOffline,
    setSimulatedOffline,
    syncingAdminFiles,
    pendingSyncCount,
    lastError,
    clearError,
    toast,
    showToast,
    lockConfig,
    isLocked,
    biometricSupported,
    unlockWithPin,
    unlockWithBiometric,
    configureAppLock,
    disableAppLock,
    lockNow,
    login,
    requestLogout,
    confirmLogout,
    sendMessage,
    retryQueuedItem,
    discardQueuedItem,
    refreshAll,
    refreshTeam,
    ensureAttachmentLocal,
    confirmFreeCloudSpace,
    confirmFreeCloudSpaceMany,
    clearGroupChat,
    clearLocalDeviceCache,
    resetVaultCompletely,
    cloudBytesUsed,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
