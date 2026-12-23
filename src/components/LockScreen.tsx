import { useEffect, useState, type FormEvent } from 'react';
import { Fingerprint, Lock, LogOut } from 'lucide-react';
import { useApp } from '../context/AppContext';

export function LockScreen() {
  const {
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
        setError('Incorrect PIN');
        setPin('');
      }
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="flex h-full flex-col items-center justify-center bg-black px-6 pt-safe pb-safe">
      <div className="w-full max-w-[300px] text-center">
        <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-[#141416] text-white">
          <Lock className="h-5 w-5" />
        </div>
        <h2 className="text-lg font-semibold tracking-tight text-white">Locked</h2>

        <form onSubmit={handleSubmit} className="mt-6 space-y-3">
          <input
            type="password"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={6}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
            placeholder="••••"
            autoFocus
            className="w-full rounded-2xl border border-white/[0.1] bg-[#141416] py-3.5 text-center text-2xl tracking-[0.55em] text-white placeholder-zinc-600 outline-none focus:border-[#0a84ff]"
          />
          {error && <p className="text-xs text-rose-400">{error}</p>}

          <button
            type="submit"
            disabled={pin.length < 4 || checking}
            className="w-full rounded-2xl bg-white py-3 text-sm font-semibold text-black hover:bg-zinc-200 disabled:opacity-40"
          >
            Unlock
          </button>
        </form>

        {lockConfig?.biometricEnabled && biometricSupported && (
          <button
            type="button"
            onClick={() => void unlockWithBiometric()}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl border border-white/10 bg-[#141416] py-3 text-xs font-medium text-zinc-200 hover:bg-zinc-900"
          >
            <Fingerprint className="h-4 w-4 text-[#0a84ff]" />
            Biometric Unlock
          </button>
        )}

        <button
          type="button"
          onClick={() => void confirmLogout()}
          className="mt-6 inline-flex items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-300"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign out
        </button>
      </div>
    </div>
  );
}
