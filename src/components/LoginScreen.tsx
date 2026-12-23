import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Lock, ShieldCheck, User } from 'lucide-react';
import { useApp } from '../context/AppContext';

export function LoginScreen() {
  const { login, isLiveMode } = useApp();
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(loginId, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const quickFill = (id: string, pass: string) => {
    setLoginId(id);
    setPassword(pass);
    setError(null);
  };

  return (
    <div className="flex h-full flex-col justify-center overflow-y-auto bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 px-5 py-8 pt-safe pb-safe">
      <div className="mx-auto w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <img src="/icon.svg" alt="AELIOS" className="mb-4 h-16 w-16 rounded-2xl shadow-lg shadow-indigo-500/20" />
          <h1 className="text-2xl font-bold tracking-tight text-white">AELIOS</h1>
          <p className="mt-1 text-sm text-slate-400">
            Team messaging with private employee sessions &amp; permanent admin archive
          </p>
          {!isLiveMode && (
            <span className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-500/10 px-3 py-1 text-[11px] font-medium text-amber-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              Local Demo Mode (add Supabase keys for live sync)
            </span>
          )}
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/80 p-5 shadow-2xl backdrop-blur"
        >
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">Employee / Admin ID</label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={loginId}
                onChange={(e) => setLoginId(e.target.value.toUpperCase())}
                placeholder="e.g. EMP001 or ADMIN1"
                autoCapitalize="characters"
                autoComplete="username"
                required
                className="w-full rounded-xl border border-slate-700 bg-slate-950/70 py-2.5 pl-10 pr-3 text-sm text-white placeholder-slate-500 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/25"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">Password</label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type={showPass ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                autoComplete="current-password"
                required
                className="w-full rounded-xl border border-slate-700 bg-slate-950/70 py-2.5 pl-10 pr-10 text-sm text-white placeholder-slate-500 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/25"
              />
              <button
                type="button"
                onClick={() => setShowPass((s) => !s)}
                aria-label="Toggle password visibility"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
              >
                {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-indigo-600 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500 disabled:opacity-60"
          >
            {submitting ? 'Signing in…' : 'Sign In'}
          </button>
        </form>

        {!isLiveMode && (
          <div className="mt-5 rounded-2xl border border-slate-800/90 bg-slate-900/50 p-4">
            <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Demo Test Accounts
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => quickFill('ADMIN1', 'admin123')}
                className="rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-3 py-2 text-left text-xs text-indigo-200 hover:bg-indigo-500/20"
              >
                <div className="font-semibold">ADMIN1</div>
                <div className="text-[10px] text-indigo-300/80">admin123</div>
              </button>
              <button
                type="button"
                onClick={() => quickFill('ADMIN2', 'admin123')}
                className="rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-3 py-2 text-left text-xs text-indigo-200 hover:bg-indigo-500/20"
              >
                <div className="font-semibold">ADMIN2</div>
                <div className="text-[10px] text-indigo-300/80">admin123</div>
              </button>
              <button
                type="button"
                onClick={() => quickFill('EMP001', 'emp123')}
                className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-left text-xs text-sky-200 hover:bg-sky-500/20"
              >
                <div className="font-semibold">EMP001</div>
                <div className="text-[10px] text-sky-300/80">emp123</div>
              </button>
              <button
                type="button"
                onClick={() => quickFill('EMP002', 'emp123')}
                className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-left text-xs text-sky-200 hover:bg-sky-500/20"
              >
                <div className="font-semibold">EMP002</div>
                <div className="text-[10px] text-sky-300/80">emp123</div>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
