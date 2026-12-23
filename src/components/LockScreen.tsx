import { useEffect, useState, type FormEvent } from 'react';
import { Fingerprint, Lock, LogOut } from 'lucide-react';
import { useApp } from '../context/AppContext';

export function LockScreen() {
  const {
    session,
    lockConfig,
    biometricSupported,
    unlockWithPin,
    unlockWithBiometric,
    confirmLogout,
  } = useApp();
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    if (lockConfig?.biometricEnabled && biometricSupported) {
      void unlockWithBiometric();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setChecking(true);
    try {
      const ok = await unlockWithPin(pin);
      if (!ok) {
        setError('Incorrect PIN. Please try again.');
        setPin('');
      }
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="flex h-full flex-col items-center justify-center bg-slate-950 px-6 pt-safe pb-safe">
      <div className="w-full max-w-xs rounded-2xl border border-slate-800 bg-slate-900/90 p-6 text-center shadow-2xl">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-400">
          <Lock className="h-7 w-7" />
        </div>
        <h2 className="text-lg font-semibold text-white">Admin Lock</h2>
        <p className="mt-1 text-xs text-slate-400">
          Enter PIN to access {session?.user.display_name}&apos;s saved documents
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-3">
          <input
            type="password"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={6}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
            placeholder="••••"
            autoFocus
            className="w-full rounded-xl border border-slate-700 bg-slate-950 py-3 text-center text-2xl tracking-[0.5em] text-white outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/30"
          />
          {error && <p className="text-xs text-rose-400">{error}</p>}

          <button
            type="submit"
            disabled={pin.length < 4 || checking}
            className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            Unlock
          </button>
        </form>

        {lockConfig?.biometricEnabled && biometricSupported && (
          <button
            type="button"
            onClick={() => void unlockWithBiometric()}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/70 py-2.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
          >
            <Fingerprint className="h-4 w-4 text-indigo-400" />
            Use Fingerprint / Face ID
          </button>
        )}

        <button
          type="button"
          onClick={() => void confirmLogout()}
          className="mt-4 inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-300"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign out instead
        </button>
      </div>
    </div>
  );
}
