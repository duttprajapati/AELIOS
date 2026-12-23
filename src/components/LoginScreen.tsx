import { useState, type FormEvent } from 'react';
import { Eye, EyeOff } from 'lucide-react';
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

  return (
    <div className="flex h-full flex-col justify-center overflow-y-auto bg-black px-6 py-8 pt-safe pb-safe">
      <div className="mx-auto w-full max-w-[340px]">
        <div className="mb-8 flex flex-col items-center text-center">
          <img
            src="/icon.svg"
            alt="AELIOS"
            className="mb-4 h-16 w-16 rounded-[20px] shadow-2xl shadow-blue-500/15"
          />
          <h1 className="text-[26px] font-semibold tracking-tight text-white">AELIOS</h1>
          {!isLiveMode && (
            <span className="mt-2 rounded-full border border-white/10 bg-zinc-900 px-2.5 py-0.5 text-[10px] font-medium text-zinc-400">
              Demo Mode
            </span>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="overflow-hidden rounded-2xl border border-white/[0.1] bg-[#141416]">
            <input
              type="text"
              value={loginId}
              onChange={(e) => setLoginId(e.target.value.toUpperCase())}
              placeholder="ID"
              autoCapitalize="characters"
              autoComplete="username"
              required
              className="w-full border-b border-white/[0.08] bg-transparent px-4 py-3.5 text-[15px] text-white placeholder-zinc-500 outline-none focus:bg-white/[0.03]"
            />
            <div className="relative">
              <input
                type={showPass ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                autoComplete="current-password"
                required
                className="w-full bg-transparent px-4 py-3.5 pr-12 text-[15px] text-white placeholder-zinc-500 outline-none focus:bg-white/[0.03]"
              />
              <button
                type="button"
                onClick={() => setShowPass((s) => !s)}
                aria-label="Toggle password visibility"
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-zinc-500 hover:text-zinc-200"
              >
                {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {error && (
            <p className="px-1 text-center text-xs text-rose-400">{error}</p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="mt-2 w-full rounded-2xl bg-white py-3.5 text-[15px] font-semibold text-black transition active:scale-[0.99] hover:bg-zinc-200 disabled:opacity-50"
          >
            {submitting ? 'Signing in…' : 'Sign In'}
          </button>
        </form>

        {!isLiveMode && (
          <div className="mt-6 grid grid-cols-2 gap-2">
            {[
              ['ADMIN1', 'admin123'],
              ['EMP001', 'emp123'],
            ].map(([id, pw]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setLoginId(id);
                  setPassword(pw);
                  setError(null);
                }}
                className="rounded-xl border border-white/[0.08] bg-[#141416] px-3 py-2 text-xs text-zinc-300 hover:bg-zinc-900"
              >
                {id}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
