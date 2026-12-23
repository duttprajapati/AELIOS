import { useState, type FormEvent } from 'react';
import { KeyRound, Plus, UserCheck, UserX } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  createTeamMember,
  resetTeamMemberPassword,
  setTeamMemberActive,
} from '../lib/dataService';
import type { UserProfile, UserRole } from '../types';

export function AdminTeamView() {
  const { session, teamMembers, refreshTeam, showToast } = useApp();
  const [showAdd, setShowAdd] = useState(false);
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
      setShowAdd(false);
      await refreshTeam();
      showToast('Account added');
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
      showToast(err instanceof Error ? err.message : 'Failed to update.');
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
      showToast(err instanceof Error ? err.message : 'Reset failed.');
    } finally {
      setResetBusy(false);
    }
  };

  return (
    <div className="scroll-smooth-touch h-full overflow-y-auto bg-black px-4 py-4">
      <div className="mx-auto max-w-2xl space-y-4 pb-6">
        {/* Top Action Bar */}
        <div className="flex items-center justify-between px-1">
          <span className="text-xs font-medium text-zinc-500">
            {teamMembers.length} members
          </span>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              showAdd
                ? 'bg-white/10 text-zinc-200'
                : 'bg-white text-black hover:bg-zinc-200'
            }`}
          >
            <Plus className="h-3.5 w-3.5" />
            {showAdd ? 'Close' : 'Add Member'}
          </button>
        </div>

        {/* Collapsible Add Form */}
        {showAdd && (
          <form
            onSubmit={handleCreate}
            className="space-y-2.5 rounded-2xl border border-white/[0.08] bg-[#141416] p-4"
          >
            <div className="grid gap-2 sm:grid-cols-2">
              <input
                type="text"
                value={loginId}
                onChange={(e) => setLoginId(e.target.value.toUpperCase())}
                placeholder="ID (e.g. EMP006)"
                required
                className="rounded-xl border border-white/[0.08] bg-black px-3 py-2.5 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#0a84ff]"
              />
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Name"
                required
                className="rounded-xl border border-white/[0.08] bg-black px-3 py-2.5 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#0a84ff]"
              />
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="rounded-xl border border-white/[0.08] bg-black px-3 py-2.5 text-xs text-white outline-none focus:border-[#0a84ff]"
              >
                <option value="employee">Employee</option>
                <option value="admin">Admin</option>
              </select>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password (min 6)"
                minLength={6}
                required
                className="rounded-xl border border-white/[0.08] bg-black px-3 py-2.5 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#0a84ff]"
              />
            </div>

            {formError && <p className="text-xs text-rose-400">{formError}</p>}

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-[#0a84ff] py-2.5 text-xs font-semibold text-white hover:bg-blue-400 disabled:opacity-50"
            >
              {busy ? 'Creating…' : 'Create Account'}
            </button>
          </form>
        )}

        {/* Inset Member List */}
        <div className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl border border-white/[0.08] bg-[#141416]">
          {teamMembers.map((member) => {
            const isSelf = session?.user.id === member.id;
            return (
              <div
                key={member.id}
                className={`flex items-center justify-between gap-3 px-4 py-3 ${
                  member.active ? '' : 'opacity-50'
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                      member.role === 'admin'
                        ? 'bg-white text-black'
                        : 'bg-white/[0.08] text-zinc-200'
                    }`}
                  >
                    {member.display_name.slice(0, 1).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium text-white">
                      {member.display_name}
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      {member.login_id} · {member.role === 'admin' ? 'Admin' : 'Employee'}
                      {!member.active ? ' · Disabled' : ''}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setResetTarget(member);
                      setNewPass('');
                    }}
                    title="Reset Password"
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.06] text-zinc-300 hover:bg-white/[0.14] hover:text-white"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                  </button>
                  {!isSelf && (
                    <button
                      type="button"
                      onClick={() => void handleToggleActive(member)}
                      title={member.active ? 'Disable' : 'Enable'}
                      className={`flex h-8 w-8 items-center justify-center rounded-full ${
                        member.active
                          ? 'bg-white/[0.06] text-rose-400 hover:bg-rose-500/15'
                          : 'bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25'
                      }`}
                    >
                      {member.active ? (
                        <UserX className="h-3.5 w-3.5" />
                      ) : (
                        <UserCheck className="h-3.5 w-3.5" />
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-6 backdrop-blur-sm">
          <form
            onSubmit={handleResetPassword}
            className="w-full max-w-[320px] rounded-[24px] border border-white/10 bg-[#1c1c1e] p-5 shadow-2xl"
          >
            <h3 className="text-center text-[16px] font-semibold text-white">
              Reset {resetTarget.login_id}
            </h3>
            <input
              type="password"
              minLength={6}
              required
              value={newPass}
              onChange={(e) => setNewPass(e.target.value)}
              placeholder="New password (min 6)"
              className="mt-4 w-full rounded-xl border border-white/[0.08] bg-black px-3 py-2.5 text-sm text-white placeholder-zinc-500 outline-none focus:border-[#0a84ff]"
            />
            <div className="mt-4 flex gap-2.5">
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="flex-1 rounded-xl bg-white/10 py-2.5 text-xs font-semibold text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={resetBusy}
                className="flex-1 rounded-xl bg-white py-2.5 text-xs font-semibold text-black disabled:opacity-50"
              >
                {resetBusy ? 'Saving…' : 'Update'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
