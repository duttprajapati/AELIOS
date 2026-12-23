import { useState, type FormEvent } from 'react';
import {
  Fingerprint,
  Lock,
  LogOut,
  ShieldCheck,
  Smartphone,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

export function SettingsView({ onLogout }: { onLogout: () => void }) {
  const {
    session,
    isLiveMode,
    simulatedOffline,
    setSimulatedOffline,
    lockConfig,
    biometricSupported,
    configureAppLock,
    disableAppLock,
    lockNow,
  } = useApp();

  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [bio, setBio] = useState(Boolean(lockConfig?.biometricEnabled));
  const [lockVault, setLockVault] = useState(Boolean(lockConfig?.lockOnVaultOpen));
  const [pinErr, setPinErr] = useState<string | null>(null);

  if (!session) return null;
  const isAdmin = session.user.role === 'admin';

  const handleSaveLock = async (e: FormEvent) => {
    e.preventDefault();
    setPinErr(null);
    if (!/^\d{4,6}$/.test(pin)) {
      setPinErr('PIN must be 4 to 6 digits.');
      return;
    }
    if (pin !== confirmPin) {
      setPinErr('PINs do not match.');
      return;
    }
    await configureAppLock(pin, bio && biometricSupported, lockVault);
    setPin('');
    setConfirmPin('');
  };

  return (
    <div className="scroll-smooth-touch h-full overflow-y-auto px-4 py-4">
      <div className="mx-auto max-w-xl space-y-4 pb-6">
        {/* Account Card */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-white">{session.user.display_name}</h2>
              <p className="text-xs text-slate-400">
                ID: {session.user.login_id} • Role: {session.user.role.toUpperCase()}
              </p>
            </div>
            <span
              className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                isLiveMode
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-amber-500/15 text-amber-300'
              }`}
            >
              {isLiveMode ? 'Live Cloud' : 'Demo Mode'}
            </span>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-slate-400">
            {isAdmin
              ? 'All messages and downloaded attachments remain permanently stored on this admin device even after logging out.'
              : 'Closing the app keeps your active session open. Tapping Logout clears all messages from your view so your next login starts blank.'}
          </p>
        </div>

        {/* Admin App Lock */}
        {isAdmin && (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-indigo-400" />
                <h3 className="text-sm font-semibold text-white">Admin App Lock (PIN / Biometric)</h3>
              </div>
              {lockConfig?.enabled && (
                <button
                  type="button"
                  onClick={lockNow}
                  className="rounded-lg border border-indigo-500/30 bg-indigo-500/15 px-2.5 py-1 text-[11px] font-medium text-indigo-200 hover:bg-indigo-500/25"
                >
                  Lock Now
                </button>
              )}
            </div>

            <form onSubmit={handleSaveLock} className="mt-3 space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                  placeholder={lockConfig?.enabled ? 'New PIN (4-6 digits)' : 'Set PIN (4-6 digits)'}
                  className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-indigo-500"
                />
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="Confirm PIN"
                  className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-indigo-500"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={lockVault}
                  onChange={(e) => setLockVault(e.target.checked)}
                  className="rounded border-slate-600 bg-slate-950 text-indigo-600"
                />
                Also require lock when opening Vault tab
              </label>

              <label className="flex items-center gap-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  disabled={!biometricSupported}
                  checked={bio && biometricSupported}
                  onChange={(e) => setBio(e.target.checked)}
                  className="rounded border-slate-600 bg-slate-950 text-indigo-600 disabled:opacity-40"
                />
                <Fingerprint className="h-3.5 w-3.5 text-indigo-400" />
                {biometricSupported
                  ? 'Enable Fingerprint / Face ID unlock'
                  : 'Biometric unlock available in native Android build'}
              </label>

              {pinErr && <p className="text-xs text-rose-400">{pinErr}</p>}

              <div className="flex gap-2">
                <button
                  type="submit"
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
                >
                  {lockConfig?.enabled ? 'Update PIN Lock' : 'Enable PIN Lock'}
                </button>
                {lockConfig?.enabled && (
                  <button
                    type="button"
                    onClick={disableAppLock}
                    className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-700"
                  >
                    Disable Lock
                  </button>
                )}
              </div>
            </form>
          </div>
        )}

        {/* Demo Mode Offline Queue Simulator */}
        {!isLiveMode && (
          <div className="rounded-2xl border border-amber-500/25 bg-amber-500/5 p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                  {simulatedOffline ? <WifiOff className="h-4 w-4" /> : <Wifi className="h-4 w-4" />}
                  Test Weak Signal / Offline Queue
                </h3>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  Toggle offline to see messages queue safely &amp; trigger the logout guard warning.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSimulatedOffline(!simulatedOffline)}
                className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold ${
                  simulatedOffline
                    ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                    : 'bg-amber-600 text-white hover:bg-amber-500'
                }`}
              >
                {simulatedOffline ? 'Go Online' : 'Simulate Offline'}
              </button>
            </div>
          </div>
        )}

        {/* Install Guide (iOS PWA & Android) */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
          <div className="flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-sky-400" />
            <h3 className="text-sm font-semibold text-white">Install on Phone ($0 Free)</h3>
          </div>
          <ul className="mt-2 space-y-1.5 text-xs text-slate-400">
            <li className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-400" />
              <span>
                <strong className="text-slate-200">iPhone (iOS):</strong> Open the deployed web URL
                in <strong>Safari</strong> → tap <strong>Share</strong> →{' '}
                <strong>Add to Home Screen</strong>.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
              <span>
                <strong className="text-slate-200">Android:</strong> Install the native{' '}
                <code>.apk</code> built via GitHub Actions (see <code>SETUP.md</code>) for native
                filesystem archiving &amp; biometrics.
              </span>
            </li>
          </ul>
        </div>

        {/* Logout */}
        <button
          type="button"
          onClick={onLogout}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-rose-500/30 bg-rose-500/10 py-3 text-sm font-semibold text-rose-300 hover:bg-rose-500/20"
        >
          <LogOut className="h-4 w-4" />
          Logout
        </button>
      </div>
    </div>
  );
}
