// Supabase Edge Function: manage-users
// Deploy with: supabase functions deploy manage-users
// Allows active admins to add employees/admins, disable/enable accounts, and reset passwords
// without ever exposing the service_role key inside the mobile/web app.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.47.10';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function loginIdToEmail(loginId: string) {
  const clean = loginId.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
  return `${clean}@aelios.local`;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const authHeader = req.headers.get('Authorization');

    if (!authHeader) {
      return json({ error: 'Missing Authorization header' }, 401);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Verify caller JWT and ensure caller is an active admin
    const token = authHeader.replace(/^Bearer\s+/i, '');
    const { data: userData, error: userErr } = await adminClient.auth.getUser(token);
    if (userErr || !userData.user) {
      return json({ error: 'Unauthorized' }, 401);
    }

    const { data: callerProfile, error: profErr } = await adminClient
      .from('profiles')
      .select('id, role, active')
      .eq('id', userData.user.id)
      .single();

    if (profErr || !callerProfile || callerProfile.role !== 'admin' || !callerProfile.active) {
      return json({ error: 'Admin permission required' }, 403);
    }

    const payload = await req.json();
    const action = String(payload?.action ?? '');

    if (action === 'create_user') {
      const loginId = String(payload.login_id ?? '').trim().toUpperCase();
      const displayName = String(payload.display_name ?? '').trim();
      const role = payload.role === 'admin' ? 'admin' : 'employee';
      const password = String(payload.password ?? '');

      if (!/^[A-Z0-9._-]{3,32}$/.test(loginId)) {
        return json({ error: 'Login ID must be 3-32 characters (A-Z, 0-9, ., _, -).' }, 400);
      }
      if (!displayName) {
        return json({ error: 'Display name is required.' }, 400);
      }
      if (password.length < 6) {
        return json({ error: 'Password must be at least 6 characters.' }, 400);
      }

      const email = loginIdToEmail(loginId);
      const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { login_id: loginId, display_name: displayName, role },
      });

      if (createErr || !created.user) {
        return json({ error: createErr?.message ?? 'Could not create user.' }, 400);
      }

      const { data: profile, error: insertErr } = await adminClient
        .from('profiles')
        .insert({
          id: created.user.id,
          login_id: loginId,
          display_name: displayName,
          role,
          active: true,
        })
        .select('*')
        .single();

      if (insertErr) {
        await adminClient.auth.admin.deleteUser(created.user.id);
        return json({ error: insertErr.message }, 400);
      }

      return json({ profile });
    }

    if (action === 'set_active') {
      const userId = String(payload.user_id ?? '');
      const active = Boolean(payload.active);

      if (!userId) return json({ error: 'user_id is required' }, 400);
      if (userId === callerProfile.id && !active) {
        return json({ error: 'You cannot disable your own admin account.' }, 400);
      }

      const { error: banErr } = await adminClient.auth.admin.updateUserById(userId, {
        ban_duration: active ? 'none' : '876000h',
      });
      if (banErr) return json({ error: banErr.message }, 400);

      const { data: profile, error: updErr } = await adminClient
        .from('profiles')
        .update({ active, updated_at: new Date().toISOString() })
        .eq('id', userId)
        .select('*')
        .single();

      if (updErr) return json({ error: updErr.message }, 400);
      return json({ profile });
    }

    if (action === 'reset_password') {
      const userId = String(payload.user_id ?? '');
      const newPassword = String(payload.new_password ?? '');

      if (!userId) return json({ error: 'user_id is required' }, 400);
      if (newPassword.length < 6) {
        return json({ error: 'New password must be at least 6 characters.' }, 400);
      }

      const { error: pwdErr } = await adminClient.auth.admin.updateUserById(userId, {
        password: newPassword,
      });
      if (pwdErr) return json({ error: pwdErr.message }, 400);

      return json({ ok: true });
    }

    return json({ error: `Unknown action: ${action}` }, 400);
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Server error' }, 500);
  }
});
