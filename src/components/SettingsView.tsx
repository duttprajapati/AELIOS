import { useState, type FormEvent } from 'react';
import { Fingerprint, Lock, LogOut } from 'lucide-react';
import { useApp } from '../context/AppContext';

export function SettingsView({ onLogout }: { onLogout: () => void }) {
  const {
    session,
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
  const [showPinForm, setShowPinForm] = useState(false);

  if (!session) return null;
  const isAdmin = session.user.role === 'admin';

  const handleSaveLock = async (e: FormEvent) => {
    e.preventDefault();
    setPinErr(null);
    if (!/^\d{4,6}$/.test(pin)) {
      setPinErr('Enter 4–6 digits.');
      return;
    }
    if (pin !== confirmPin) {
      setPinErr('PINs do not match.');
      return;
    }
    await configureAppLock(pin, bio && biometricSupported, lockVault);
    setPin('');
    setConfirmPin('');
    setShowPinForm(false);
  };

  return (
    <div className="scroll-smooth-touch h-full overflow-y-auto px-4 py-5">
      <div className="mx-auto max-w-md space-y-5 pb-6">
        {/* Account */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#141416] p-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-sm font-semibold text-black">
              {session.user.display_name.slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="truncate text-[15px] font-semibold text-white">
                {session.user.display_name}
              </p>
              <p className="text-xs text-zinc-500">
                {session.user.login_id} · {isAdmin ? 'Admin' : 'Employee'}
              </p>
            </div>
          </div>
        </div>

        {/* Admin App Lock */}
        {isAdmin && (
          <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#141416]">
            <div className="flex items-center justify-between px-4 py-3.5">
              <div className="flex items-center gap-2.5">
                <Lock className="h-4 w-4 text-zinc-300" />
                <span className="text-[14px] font-medium text-white">App Lock</span>
              </div>
              <div className="flex items-center gap-2">
                {lockConfig?.enabled && (
                  <button
                    type="button"
                    onClick={lockNow}
                    className="rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-white hover:bg-white/15"
                  >
                    Lock
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowPinForm((v) => !v)}
                  className="text-xs font-medium text-[#0a84ff]"
                >
                  {lockConfig?.enabled ? (showPinForm ? 'Close' : 'Edit') : showPinForm ? 'Close' : 'Set PIN'}
                </button>
              </div>
            </div>

            {showPinForm && (
              <form
                onSubmit={handleSaveLock}
                className="space-y-3 border-t border-white/[0.07] px-4 py-3.5"
              >
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="PIN (4–6 digits)"
                    className="rounded-xl border border-white/[0.08] bg-black px-3 py-2.5 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#0a84ff]"
                  />
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={confirmPin}
                    onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="Confirm"
                    className="rounded-xl border border-white/[0.08] bg-black px-3 py-2.5 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#0a84ff]"
                  />
                </div>

                <label className="flex items-center justify-between text-xs text-zinc-300">
                  <span>Lock Vault tab</span>
                  <input
                    type="checkbox"
                    checked={lockVault}
                    onChange={(e) => setLockVault(e.target.checked)}
                    className="h-4 w-4 accent-[#0a84ff]"
                  />
                </label>

                {biometricSupported && (
                  <label className="flex items-center justify-between text-xs text-zinc-300">
                    <span className="inline-flex items-center gap-1.5">
                      <Fingerprint className="h-3.5 w-3.5 text-[#0a84ff]" />
                      Biometric unlock
                    </span>
                    <input
                      type="checkbox"
                      checked={bio}
                      onChange={(e) => setBio(e.target.checked)}
                      className="h-4 w-4 accent-[#0a84ff]"
                    />
                  </label>
                )}

                {pinErr && <p className="text-xs text-rose-400">{pinErr}</p>}

                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="flex-1 rounded-xl bg-white py-2 text-xs font-semibold text-black hover:bg-zinc-200"
                  >
                    Save
                  </button>
                  {lockConfig?.enabled && (
                    <button
                      type="button"
                      onClick={() => {
                        disableAppLock();
                        setShowPinForm(false);
                      }}
                      className="rounded-xl bg-white/10 px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-white/15"
                    >
                      Off
                    </button>
                  )}
                </div>
              </form>
            )}
          </div>
        )}

        {/* Logout */}
        <button
          type="button"
          onClick={onLogout}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-white/[0.08] bg-[#141416] py-3.5 text-[14px] font-medium text-rose-400 transition hover:bg-rose-500/10"
        >
          <LogOut className="h-4 w-4" />
          Log Out
        </button>

        <p className="pt-2 text-center text-[11px] text-zinc-600">AELIOS v1.0</p>
      </div>
    </div>
  );
}
