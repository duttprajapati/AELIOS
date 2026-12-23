import { useState } from 'react';
import {
  Archive,
  AlertTriangle,
  Lock,
  LogOut,
  MessageSquare,
  RefreshCw,
  Settings,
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
    refreshAll,
    requestLogout,
    confirmLogout,
    lockConfig,
    lockNow,
    lastError,
    clearError,
  } = useApp();

  const [logoutModal, setLogoutModal] = useState<{ open: boolean; pendingCount: number }>({
    open: false,
    pendingCount: 0,
  });

  if (!session) return null;
  const isAdmin = session.user.role === 'admin';

  const handleLogoutClick = () => {
    const { canLogoutCleanly, pendingCount } = requestLogout();
    if (canLogoutCleanly && !isAdmin) {
      // Confirm clean employee logout so they know messages will clear
      setLogoutModal({ open: true, pendingCount: 0 });
    } else if (!canLogoutCleanly) {
      setLogoutModal({ open: true, pendingCount });
    } else {
      void confirmLogout();
    }
  };

  const tabs = isAdmin
    ? ([
        { id: 'chat', label: 'Group', icon: MessageSquare },
        { id: 'vault', label: 'Vault', icon: Archive, badge: pendingSyncCount },
        { id: 'team', label: 'Team', icon: Users },
        { id: 'settings', label: 'Settings', icon: Settings },
      ] as const)
    : ([
        { id: 'chat', label: 'Group', icon: MessageSquare, badge: uploadQueue.length },
        { id: 'settings', label: 'Account', icon: Settings },
      ] as const);

  return (
    <div className="flex h-full flex-col bg-slate-950 text-slate-100">
      {/* Top Header */}
      <header className="flex shrink-0 items-center justify-between border-b border-slate-800/80 bg-slate-900/95 px-4 py-3 pt-safe backdrop-blur">
        <div className="flex min-w-0 items-center gap-2.5">
          <img src="/icon.svg" alt="AELIOS" className="h-8 w-8 rounded-lg" />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-sm font-bold tracking-tight text-white">AELIOS</h1>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                  isAdmin
                    ? 'bg-indigo-500/20 text-indigo-300'
                    : 'bg-sky-500/20 text-sky-300'
                }`}
              >
                {session.user.role}
              </span>
            </div>
            <p className="truncate text-[11px] text-slate-400">
              {session.user.display_name} ({session.user.login_id})
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {!online && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/15 px-2 py-1 text-[10px] font-medium text-amber-300">
              <WifiOff className="h-3 w-3" />
              Offline
            </span>
          )}
          <button
            type="button"
            onClick={() => void refreshAll()}
            title="Sync now"
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <RefreshCw className={`h-4 w-4 ${syncingAdminFiles ? 'animate-spin text-indigo-400' : ''}`} />
          </button>
          {isAdmin && lockConfig?.enabled && (
            <button
              type="button"
              onClick={lockNow}
              title="Lock app"
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <Lock className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={handleLogoutClick}
            title="Logout"
            className="rounded-lg p-2 text-rose-400 hover:bg-rose-500/15"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      {lastError && (
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-200">
          <span className="truncate">{lastError}</span>
          <button type="button" onClick={clearError} className="shrink-0 font-semibold hover:underline">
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

      {/* Bottom Tab Bar */}
      <nav className="shrink-0 border-t border-slate-800/80 bg-slate-900/95 px-2 pt-1.5 pb-safe backdrop-blur">
        <div className="mx-auto flex max-w-lg items-center justify-around">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            const badge = 'badge' in tab ? tab.badge ?? 0 : 0;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex min-w-[64px] flex-col items-center gap-0.5 rounded-xl px-3 py-1.5 text-[11px] font-medium transition ${
                  active ? 'text-indigo-400' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{tab.label}</span>
                {badge > 0 && (
                  <span className="absolute right-2 top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-slate-950">
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Safe Logout Guard Modal */}
      {logoutModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-5 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl">
            <div className="mb-3 flex items-center gap-2.5">
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                  logoutModal.pendingCount > 0
                    ? 'bg-amber-500/20 text-amber-400'
                    : 'bg-sky-500/20 text-sky-400'
                }`}
              >
                <AlertTriangle className="h-5 w-5" />
              </div>
              <h3 className="text-base font-semibold text-white">
                {logoutModal.pendingCount > 0 ? 'Uploads Still In Progress!' : 'End Session & Logout?'}
              </h3>
            </div>

            {logoutModal.pendingCount > 0 ? (
              <p className="text-xs leading-relaxed text-slate-300">
                You have <strong className="text-amber-300">{logoutModal.pendingCount}</strong>{' '}
                message(s) queued or uploading. Please wait until they show{' '}
                <strong className="text-emerald-300">Sent ✓</strong> before logging out so your
                files finish reaching the admins safely. (Queued items stay on this device until
                you log back in.)
              </p>
            ) : (
              <p className="text-xs leading-relaxed text-slate-300">
                Logging out clears all messages and attachments from your screen. Your next login
                will start with a <strong>blank slate</strong>. Admins keep all submitted data
                safely.
              </p>
            )}

            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setLogoutModal({ open: false, pendingCount: 0 })}
                className="flex-1 rounded-xl border border-slate-700 bg-slate-800 py-2.5 text-xs font-semibold text-white hover:bg-slate-700"
              >
                {logoutModal.pendingCount > 0 ? 'Wait for Upload' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={async () => {
                  setLogoutModal({ open: false, pendingCount: 0 });
                  await confirmLogout();
                }}
                className={`flex-1 rounded-xl py-2.5 text-xs font-semibold text-white ${
                  logoutModal.pendingCount > 0
                    ? 'bg-amber-600 hover:bg-amber-500'
                    : 'bg-rose-600 hover:bg-rose-500'
                }`}
              >
                {logoutModal.pendingCount > 0 ? 'Logout Anyway' : 'Logout & Clear'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
