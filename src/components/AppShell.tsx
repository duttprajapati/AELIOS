import { useState } from 'react';
import {
  Archive,
  AlertTriangle,
  Lock,
  MessageCircle,
  RefreshCw,
  Settings,
  Trash2,
  Users,
  WifiOff,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AdminTeamView } from './AdminTeamView';
import { AdminVaultView } from './AdminVaultView';
import { ChatView } from './ChatView';
import { SettingsView } from './SettingsView';

export function AppShell() {
  const {
    session,
    activeTab,
    setActiveTab,
    online,
    syncingAdminFiles,
    pendingSyncCount,
    uploadQueue,
    messages,
    refreshAll,
    requestLogout,
    confirmLogout,
    clearGroupChat,
    lockConfig,
    lockNow,
    lastError,
    clearError,
    showToast,
  } = useApp();

  const [logoutModal, setLogoutModal] = useState<{ open: boolean; pendingCount: number }>({
    open: false,
    pendingCount: 0,
  });
  const [clearChatOpen, setClearChatOpen] = useState(false);
  const [clearingChat, setClearingChat] = useState(false);

  if (!session) return null;
  const isAdmin = session.user.role === 'admin';

  const handleLogoutClick = () => {
    const { canLogoutCleanly, pendingCount } = requestLogout();
    if (!canLogoutCleanly || !isAdmin) {
      setLogoutModal({ open: true, pendingCount });
    } else {
      void confirmLogout();
    }
  };

  const handleClearChat = async () => {
    setClearingChat(true);
    try {
      await clearGroupChat(true);
      setClearChatOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to clear chat.');
    } finally {
      setClearingChat(false);
    }
  };

  const headerTitle =
    activeTab === 'chat'
      ? 'Group'
      : activeTab === 'vault'
        ? 'Vault'
        : activeTab === 'team'
          ? 'Team'
          : 'Settings';

  const tabs = isAdmin
    ? ([
        { id: 'chat', label: 'Group', icon: MessageCircle },
        { id: 'vault', label: 'Vault', icon: Archive, badge: pendingSyncCount },
        { id: 'team', label: 'Team', icon: Users },
        { id: 'settings', label: 'Settings', icon: Settings },
      ] as const)
    : ([
        { id: 'chat', label: 'Group', icon: MessageCircle, badge: uploadQueue.length },
        { id: 'settings', label: 'Settings', icon: Settings },
      ] as const);

  return (
    <div className="flex h-full flex-col bg-black text-[#f5f5f7]">
      {/* Minimal Apple-style Navigation Header */}
      <header className="flex shrink-0 items-center justify-between border-b border-white/[0.08] bg-black/85 px-4 py-2.5 pt-safe backdrop-blur-xl">
        <div className="flex min-w-0 items-center gap-2.5">
          <img src="/icon.svg" alt="AELIOS" className="h-7 w-7 rounded-[9px]" />
          <div className="min-w-0">
            <h1 className="truncate text-[16px] font-semibold tracking-tight text-white">
              {headerTitle}
            </h1>
          </div>
          {!online && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-300">
              <WifiOff className="h-2.5 w-2.5" />
              Offline
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          {activeTab === 'chat' && isAdmin && messages.length > 0 && (
            <button
              type="button"
              onClick={() => setClearChatOpen(true)}
              title="Clear group chat"
              className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-400 transition hover:bg-white/[0.08] hover:text-rose-400"
            >
              <Trash2 className="h-[17px] w-[17px]" />
            </button>
          )}
          <button
            type="button"
            onClick={() => void refreshAll()}
            title="Sync"
            className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-400 transition hover:bg-white/[0.08] hover:text-white"
          >
            <RefreshCw className={`h-[17px] w-[17px] ${syncingAdminFiles ? 'animate-spin text-[#0a84ff]' : ''}`} />
          </button>
          {isAdmin && lockConfig?.enabled && (
            <button
              type="button"
              onClick={lockNow}
              title="Lock"
              className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-400 transition hover:bg-white/[0.08] hover:text-white"
            >
              <Lock className="h-[17px] w-[17px]" />
            </button>
          )}
        </div>
      </header>

      {lastError && (
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-rose-500/20 bg-rose-500/10 px-4 py-2 text-xs text-rose-300">
          <span className="truncate">{lastError}</span>
          <button type="button" onClick={clearError} className="shrink-0 font-medium">
            Dismiss
          </button>
        </div>
      )}

      {/* Main Content */}
      <main className="min-h-0 flex-1 overflow-hidden">
        {activeTab === 'chat' && <ChatView />}
        {activeTab === 'vault' && isAdmin && <AdminVaultView />}
        {activeTab === 'team' && isAdmin && <AdminTeamView />}
        {activeTab === 'settings' && <SettingsView onLogout={handleLogoutClick} />}
      </main>

      {/* Clean iOS/Android Bottom Tab Bar */}
      <nav className="shrink-0 border-t border-white/[0.08] bg-black/90 px-2 pt-1.5 pb-safe backdrop-blur-xl">
        <div className="mx-auto flex max-w-md items-center justify-around">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            const badge = 'badge' in tab ? tab.badge ?? 0 : 0;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex min-h-[46px] min-w-[68px] flex-col items-center justify-center gap-0.5 rounded-xl px-3 text-[10px] font-medium transition ${
                  active ? 'text-[#0a84ff]' : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                <Icon className="h-[20px] w-[20px]" strokeWidth={active ? 2.2 : 1.75} />
                <span>{tab.label}</span>
                {badge > 0 && (
                  <span className="absolute right-3 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#0a84ff] px-1 text-[9px] font-bold text-white">
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Clear Group Chat Modal (Admin) */}
      {clearChatOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-6 backdrop-blur-sm">
          <div className="w-full max-w-[320px] rounded-[24px] border border-white/10 bg-[#1c1c1e] p-5 text-center shadow-2xl">
            <h3 className="text-[16px] font-semibold text-white">Clear Group Chat?</h3>
            <p className="mt-2 text-xs leading-relaxed text-zinc-400">
              Deletes all messages and attached cloud files for everyone. Export a backup from Vault
              first if needed.
            </p>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                disabled={clearingChat}
                onClick={() => setClearChatOpen(false)}
                className="flex-1 rounded-xl bg-white/10 py-2.5 text-xs font-semibold text-white hover:bg-white/15"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={clearingChat}
                onClick={() => void handleClearChat()}
                className="flex-1 rounded-xl bg-rose-600 py-2.5 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
              >
                {clearingChat ? 'Clearing…' : 'Clear All'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Logout Guard Modal */}
      {logoutModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-6 backdrop-blur-sm">
          <div className="w-full max-w-[320px] rounded-[24px] border border-white/10 bg-[#1c1c1e] p-5 text-center shadow-2xl">
            <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-amber-500/15 text-amber-400">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <h3 className="text-[16px] font-semibold text-white">
              {logoutModal.pendingCount > 0 ? 'Uploads Pending' : 'Logout?'}
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
              {logoutModal.pendingCount > 0
                ? `${logoutModal.pendingCount} message(s) still uploading. Wait for Sent ✓ before logging out.`
                : 'Your view will reset to blank on next login.'}
            </p>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setLogoutModal({ open: false, pendingCount: 0 })}
                className="flex-1 rounded-xl bg-white/10 py-2.5 text-xs font-semibold text-white hover:bg-white/15"
              >
                {logoutModal.pendingCount > 0 ? 'Wait' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={async () => {
                  setLogoutModal({ open: false, pendingCount: 0 });
                  await confirmLogout();
                }}
                className="flex-1 rounded-xl bg-rose-600 py-2.5 text-xs font-semibold text-white hover:bg-rose-500"
              >
                Logout
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
