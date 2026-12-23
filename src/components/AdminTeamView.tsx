import { useState, type FormEvent } from 'react';
import { KeyRound, Shield, UserCheck, UserPlus, UserX } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  createTeamMember,
  resetTeamMemberPassword,
  setTeamMemberActive,
} from '../lib/dataService';
import type { UserProfile, UserRole } from '../types';

export function AdminTeamView() {
  const { session, teamMembers, refreshTeam, showToast } = useApp();
  const [loginId, setLoginId] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<UserRole>('employee');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [resetTarget, setResetTarget] = useState<UserProfile | null>(null);
  const [newPass, setNewPass] = useState('');
  const [resetBusy, setResetBusy] = useState(false);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setBusy(true);
    try {
      await createTeamMember({ login_id: loginId, display_name: displayName, role, password });
      setLoginId('');
      setDisplayName('');
      setPassword('');
      setRole('employee');
      await refreshTeam();
      showToast('Account created ✓');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not create account.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleActive = async (member: UserProfile) => {
    if (!session) return;
    try {
      await setTeamMemberActive(member.id, !member.active, session.user.id);
      await refreshTeam();
      showToast(member.active ? `${member.login_id} disabled` : `${member.login_id} enabled`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update account.');
    }
  };

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setResetBusy(true);
    try {
      await resetTeamMemberPassword(resetTarget.id, newPass);
      showToast(`Password reset for ${resetTarget.login_id}`);
      setResetTarget(null);
      setNewPass('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to reset password.');
    } finally {
      setResetBusy(false);
    }
  };

  return (
    <div className="scroll-smooth-touch h-full overflow-y-auto px-4 py-4">
      <div className="mx-auto max-w-2xl space-y-5 pb-6">
        {/* Add Member Form */}
        <form
          onSubmit={handleCreate}
          className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/80 p-4"
        >
          <div className="flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-indigo-400" />
            <h2 className="text-sm font-semibold text-white">Add Employee or Admin</h2>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            <input
              type="text"
              value={loginId}
              onChange={(e) => setLoginId(e.target.value.toUpperCase())}
              placeholder="Login ID (e.g. EMP006)"
              required
              className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-indigo-500"
            />
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Full Name"
              required
              className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-indigo-500"
            />
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-indigo-500"
            >
              <option value="employee">Employee</option>
              <option value="admin">Admin</option>
            </select>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Initial Password (min 6 chars)"
              minLength={6}
              required
              className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-indigo-500"
            />
          </div>

          {formError && (
            <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {formError}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-indigo-600 py-2.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50 sm:w-auto sm:px-5"
          >
            {busy ? 'Creating…' : 'Create Account'}
          </button>
        </form>

        {/* Roster List */}
        <div className="space-y-2">
          <h3 className="px-1 text-xs font-semibold uppercase tracking-wider text-slate-400">
            Team Members ({teamMembers.length})
          </h3>
          {teamMembers.map((member) => {
            const isSelf = session?.user.id === member.id;
            return (
              <div
                key={member.id}
                className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5 ${
                  member.active
                    ? 'border-slate-800 bg-slate-900/90'
                    : 'border-slate-800/60 bg-slate-900/40 opacity-70'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-white">{member.display_name}</span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                        member.role === 'admin'
                          ? 'bg-indigo-500/20 text-indigo-300'
                          : 'bg-sky-500/20 text-sky-300'
                      }`}
                    >
                      {member.role === 'admin' && <Shield className="h-2.5 w-2.5" />}
                      {member.role}
                    </span>
                    {!member.active && (
                      <span className="rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-semibold text-rose-300">
                        Disabled
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-400">ID: {member.login_id}</p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setResetTarget(member);
                      setNewPass('');
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-slate-700"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    Reset PW
                  </button>
                  {!isSelf && (
                    <button
                      type="button"
                      onClick={() => void handleToggleActive(member)}
                      className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-medium ${
                        member.active
                          ? 'border border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
                          : 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                      }`}
                    >
                      {member.active ? (
                        <>
                          <UserX className="h-3.5 w-3.5" /> Disable
                        </>
                      ) : (
                        <>
                          <UserCheck className="h-3.5 w-3.5" /> Enable
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Reset Password Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-5 backdrop-blur-sm">
          <form
            onSubmit={handleResetPassword}
            className="w-full max-w-sm rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl"
          >
            <h3 className="text-base font-semibold text-white">
              Reset Password — {resetTarget.login_id}
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              Set a new temporary password for {resetTarget.display_name}.
            </p>
            <input
              type="password"
              minLength={6}
              required
              value={newPass}
              onChange={(e) => setNewPass(e.target.value)}
              placeholder="New password (min 6 chars)"
              className="mt-4 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
            />
            <div className="mt-4 flex gap-2.5">
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="flex-1 rounded-xl border border-slate-700 bg-slate-800 py-2.5 text-xs font-semibold text-white hover:bg-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={resetBusy}
                className="flex-1 rounded-xl bg-indigo-600 py-2.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                {resetBusy ? 'Saving…' : 'Update Password'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
