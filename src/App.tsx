import { AppShell } from './components/AppShell';
import { LockScreen } from './components/LockScreen';
import { LoginScreen } from './components/LoginScreen';
import { useApp } from './context/AppContext';

export default function App() {
  const { booting, session, isLocked, toast } = useApp();

  if (booting) {
    return (
      <div className="flex h-full items-center justify-center bg-slate-950 text-slate-300">
        <div className="flex flex-col items-center gap-3">
          <div className="h-10 w-10 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
          <p className="text-sm font-medium tracking-wide">Loading AELIOS…</p>
        </div>
      </div>
    );
  }

  return (
    <>
      {!session ? <LoginScreen /> : isLocked ? <LockScreen /> : <AppShell />}
      {toast && (
        <div className="pointer-events-none fixed inset-x-0 top-4 z-50 flex justify-center px-4 pt-safe">
          <div className="rounded-full border border-indigo-400/30 bg-slate-900/95 px-4 py-2 text-xs font-medium text-white shadow-xl backdrop-blur">
            {toast}
          </div>
        </div>
      )}
    </>
  );
}
