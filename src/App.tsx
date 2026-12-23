import { AppShell } from './components/AppShell';
import { LockScreen } from './components/LockScreen';
import { LoginScreen } from './components/LoginScreen';
import { useApp } from './context/AppContext';

export default function App() {
  const { booting, session, isLocked, toast } = useApp();

  if (booting) {
    return (
      <div className="flex h-full items-center justify-center bg-black text-white">
        <div className="flex flex-col items-center gap-4">
          <img src="/icon.svg" alt="AELIOS" className="h-14 w-14 rounded-[18px]" />
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-white/20 border-t-white" />
        </div>
      </div>
    );
  }

  return (
    <>
      {!session ? <LoginScreen /> : isLocked ? <LockScreen /> : <AppShell />}
      {toast && (
        <div className="pointer-events-none fixed inset-x-0 top-3 z-50 flex justify-center px-4 pt-safe">
          <div className="rounded-full border border-white/15 bg-zinc-900/95 px-4 py-2 text-xs font-medium text-white shadow-2xl backdrop-blur-xl">
            {toast}
          </div>
        </div>
      )}
    </>
  );
}
