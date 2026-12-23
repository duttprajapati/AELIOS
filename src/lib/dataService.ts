import { IS_LIVE_MODE, STORAGE_KEYS } from '../config';
import type {
  AttachmentDownloadReceipt,
  AttachmentItem,
  ChatMessage,
  QueuedMessage,
  UserProfile,
  UserRole,
} from '../types';
import { hashSecret, randomId, randomSalt } from './crypto';
import { loginIdToEmail, normalizeLoginId, sanitizeFileName } from './format';
import { idbClear, idbDelete, idbGet, idbGetAll, idbPut, idbPutMany, type StoredBlobRecord } from './idb';
import { hasAdminLocalFile } from './nativeStorage';
import { supabase } from './supabase';

// ---------------------------------------------------------------------------
// Demo Mode Seed Data (only used when VITE_SUPABASE_URL/ANON_KEY are empty)
// ---------------------------------------------------------------------------

interface DemoUserRecord extends UserProfile {
  salt: string;
  password_hash: string;
}

function makeSamplePngBlob(label: string, color: string): Blob {
  // Valid minimal SVG image rendered cleanly inside <img> tags & exported as a real file
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400">
    <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${color}"/><stop offset="100%" stop-color="#0f172a"/></linearGradient></defs>
    <rect width="640" height="400" rx="20" fill="url(#bg)"/>
    <rect x="32" y="32" width="576" height="336" rx="14" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="2"/>
    <text x="56" y="185" fill="#fff" font-family="sans-serif" font-size="38" font-weight="700">${label}</text>
    <text x="56" y="232" fill="rgba(255,255,255,0.78)" font-family="sans-serif" font-size="20">Sample AELIOS attachment stored in archive</text>
  </svg>`;
  return new Blob([svg], { type: 'image/svg+xml' });
}

function makeSamplePdfBlob(title: string): Blob {
  const safe = title.replace(/[()\\]/g, '');
  const content = `BT /F1 18 Tf 50 720 Td (${safe}) Tj ET`;
  const pdf = `%PDF-1.4
1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj
2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj
3 0 obj << /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /MediaBox [0 0 612 792] /Contents 5 0 R >> endobj
4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj
5 0 obj << /Length ${content.length} >> stream
${content}
endstream endobj
xref
0 6
0000000000 65535 f 
0000000010 00000 n 
0000000060 00000 n 
0000000117 00000 n 
0000000241 00000 n 
0000000311 00000 n 
trailer << /Size 6 /Root 1 0 R >>
startxref
${365 + content.length}
%%EOF`;
  return new Blob([pdf], { type: 'application/pdf' });
}

export async function ensureDemoSeeded(): Promise<void> {
  if (IS_LIVE_MODE) return;
  if (localStorage.getItem(STORAGE_KEYS.demoSeeded) === '1') return;

  const existing = await idbGetAll<DemoUserRecord>('demo_users');
  if (existing.length > 0) {
    localStorage.setItem(STORAGE_KEYS.demoSeeded, '1');
    return;
  }

  const now = Date.now();
  const makeUser = async (
    id: string,
    login_id: string,
    display_name: string,
    role: UserRole,
    password: string
  ): Promise<DemoUserRecord> => {
    const salt = randomSalt();
    return {
      id,
      login_id,
      display_name,
      role,
      active: true,
      created_at: new Date(now - 86400000 * 30).toISOString(),
      salt,
      password_hash: await hashSecret(password, salt),
    };
  };

  const users = await Promise.all([
    makeUser('u-admin-1', 'ADMIN1', 'Alex (Admin)', 'admin', 'admin123'),
    makeUser('u-admin-2', 'ADMIN2', 'Priya (Admin)', 'admin', 'admin123'),
    makeUser('u-admin-3', 'ADMIN3', 'Sam (Admin)', 'admin', 'admin123'),
    makeUser('u-emp-1', 'EMP001', 'Rohan Patel', 'employee', 'emp123'),
    makeUser('u-emp-2', 'EMP002', 'Meera Nair', 'employee', 'emp123'),
    makeUser('u-emp-3', 'EMP003', 'Arjun Mehta', 'employee', 'emp123'),
  ]);

  await idbPutMany('demo_users', users);

  const imgBlob = makeSamplePngBlob('Site Inspection Photo', '#4f46e5');
  const pdfBlob = makeSamplePdfBlob('AELIOS Daily Report - Sample PDF');
  const att1Id = 'demo-att-1';
  const att2Id = 'demo-att-2';

  await idbPutMany<StoredBlobRecord>('demo_files', [
    {
      id: att1Id,
      file_name: 'site-gate-check.svg',
      mime_type: 'image/svg+xml',
      size_bytes: imgBlob.size,
      blob: imgBlob,
      saved_at: new Date(now - 3600000 * 5).toISOString(),
    },
    {
      id: att2Id,
      file_name: 'daily-report.pdf',
      mime_type: 'application/pdf',
      size_bytes: pdfBlob.size,
      blob: pdfBlob,
      saved_at: new Date(now - 3600000 * 4).toISOString(),
    },
  ]);

  const msg1Id = 'demo-msg-1';
  const msg2Id = 'demo-msg-2';
  const msg3Id = 'demo-msg-3';

  const seededMessages: ChatMessage[] = [
    {
      id: msg1Id,
      sender_id: 'u-emp-1',
      sender_login_id: 'EMP001',
      sender_name: 'Rohan Patel',
      sender_role: 'employee',
      body: 'Morning team — gate inspection completed and attached the site snapshot.',
      created_at: new Date(now - 3600000 * 5).toISOString(),
      attachments: [
        {
          id: att1Id,
          message_id: msg1Id,
          file_name: 'site-gate-check.svg',
          mime_type: 'image/svg+xml',
          file_kind: 'photo',
          size_bytes: imgBlob.size,
          storage_path: `u-emp-1/${msg1Id}/site-gate-check.svg`,
          cloud_purged: false,
          created_at: new Date(now - 3600000 * 5).toISOString(),
          downloads: [
            {
              attachment_id: att1Id,
              admin_id: 'u-admin-2',
              admin_login_id: 'ADMIN2',
              admin_name: 'Priya (Admin)',
              downloaded_at: new Date(now - 3600000 * 4.8).toISOString(),
            },
          ],
        },
      ],
    },
    {
      id: msg2Id,
      sender_id: 'u-emp-2',
      sender_login_id: 'EMP002',
      sender_name: 'Meera Nair',
      sender_role: 'employee',
      body: 'Uploaded the daily PDF report for everyone.',
      created_at: new Date(now - 3600000 * 4).toISOString(),
      attachments: [
        {
          id: att2Id,
          message_id: msg2Id,
          file_name: 'daily-report.pdf',
          mime_type: 'application/pdf',
          file_kind: 'pdf',
          size_bytes: pdfBlob.size,
          storage_path: `u-emp-2/${msg2Id}/daily-report.pdf`,
          cloud_purged: false,
          created_at: new Date(now - 3600000 * 4).toISOString(),
          downloads: [
            {
              attachment_id: att2Id,
              admin_id: 'u-admin-2',
              admin_login_id: 'ADMIN2',
              admin_name: 'Priya (Admin)',
              downloaded_at: new Date(now - 3600000 * 3.9).toISOString(),
            },
            {
              attachment_id: att2Id,
              admin_id: 'u-admin-3',
              admin_login_id: 'ADMIN3',
              admin_name: 'Sam (Admin)',
              downloaded_at: new Date(now - 3600000 * 3.5).toISOString(),
            },
          ],
        },
      ],
    },
    {
      id: msg3Id,
      sender_id: 'u-admin-2',
      sender_login_id: 'ADMIN2',
      sender_name: 'Priya (Admin)',
      sender_role: 'admin',
      body: 'Received both files! Thanks team.',
      reply_to_id: msg2Id,
      reply_preview: 'Uploaded the daily PDF report for everyone.',
      reply_sender_name: 'Meera Nair',
      created_at: new Date(now - 3600000 * 3).toISOString(),
      attachments: [],
    },
  ];

  await idbPutMany('demo_messages', seededMessages);
  localStorage.setItem(STORAGE_KEYS.demoSeeded, '1');
}

function stripDemoUser(u: DemoUserRecord): UserProfile {
  return {
    id: u.id,
    login_id: u.login_id,
    display_name: u.display_name,
    role: u.role,
    active: u.active,
    created_at: u.created_at,
    updated_at: u.updated_at,
  };
}

// ---------------------------------------------------------------------------
// Simulated Offline Flag (for testing offline queue in Demo Mode)
// ---------------------------------------------------------------------------

export function isEffectivelyOffline(): boolean {
  if (!navigator.onLine) return true;
  if (!IS_LIVE_MODE && localStorage.getItem(STORAGE_KEYS.simulatedOffline) === '1') return true;
  return false;
}

// ---------------------------------------------------------------------------
// Auth & Sessions
// ---------------------------------------------------------------------------

export async function loginWithIdPassword(
  rawLoginId: string,
  password: string
): Promise<{ user: UserProfile; sessionStartedAt: string | null }> {
  const loginId = normalizeLoginId(rawLoginId);
  if (!loginId || !password) {
    throw new Error('Please enter both ID and password.');
  }

  if (!IS_LIVE_MODE || !supabase) {
    await ensureDemoSeeded();
    const users = await idbGetAll<DemoUserRecord>('demo_users');
    const found = users.find((u) => u.login_id === loginId);
    if (!found) throw new Error('Invalid ID or password.');
    if (!found.active) throw new Error('This account has been disabled by an admin.');
    const checkHash = await hashSecret(password, found.salt);
    if (checkHash !== found.password_hash) throw new Error('Invalid ID or password.');

    const profile = stripDemoUser(found);
    const sessionStartedAt = profile.role === 'employee' ? new Date().toISOString() : null;
    return { user: profile, sessionStartedAt };
  }

  const email = loginIdToEmail(loginId);
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) {
    throw new Error(error?.message || 'Invalid ID or password.');
  }

  const { data: profile, error: profErr } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', data.user.id)
    .single();

  if (profErr || !profile) {
    await supabase.auth.signOut();
    throw new Error('Profile not found. Contact your admin.');
  }
  if (!profile.active) {
    await supabase.auth.signOut();
    throw new Error('This account has been disabled by an admin.');
  }

  let sessionStartedAt: string | null = null;
  if (profile.role === 'employee') {
    const { data: serverStart, error: startErr } = await supabase.rpc('start_employee_session');
    if (startErr) throw new Error(startErr.message);
    sessionStartedAt = String(serverStart ?? new Date().toISOString());
  }

  return { user: profile as UserProfile, sessionStartedAt };
}

export async function logoutRemote(role: UserRole): Promise<void> {
  if (!IS_LIVE_MODE || !supabase) return;
  try {
    if (role === 'employee') {
      await supabase.rpc('end_employee_session');
    }
  } catch {
    // proceed to local sign out even if network dropped
  }
  try {
    await supabase.auth.signOut();
  } catch {
    // ignore
  }
}

// ---------------------------------------------------------------------------
// Messages & Attachments
// ---------------------------------------------------------------------------

async function attachLocalFlags(messages: ChatMessage[], isAdmin: boolean): Promise<ChatMessage[]> {
  if (!isAdmin) return messages;
  const enriched = await Promise.all(
    messages.map(async (m) => ({
      ...m,
      attachments: await Promise.all(
        m.attachments.map(async (a) => ({
          ...a,
          saved_locally: await hasAdminLocalFile(a.id),
        }))
      ),
    }))
  );
  return enriched;
}

export async function fetchMessages(
  user: UserProfile,
  sessionStartedAt: string | null
): Promise<ChatMessage[]> {
  if (!IS_LIVE_MODE || !supabase) {
    await ensureDemoSeeded();
    const all = await idbGetAll<ChatMessage>('demo_messages');
    const filtered =
      user.role === 'admin'
        ? all
        : all.filter((m) => (sessionStartedAt ? m.created_at >= sessionStartedAt : false));
    filtered.sort((a, b) => a.created_at.localeCompare(b.created_at));
    return attachLocalFlags(filtered, user.role === 'admin');
  }

  let query = supabase
    .from('messages')
    .select(
      `
      *,
      attachments (
        *,
        downloads:attachment_downloads (*)
      )
    `
    )
    .order('created_at', { ascending: true });

  if (user.role === 'employee' && sessionStartedAt) {
    query = query.gte('created_at', sessionStartedAt);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);

  const normalized: ChatMessage[] = (data ?? []).map((row) => ({
    id: row.id,
    sender_id: row.sender_id,
    sender_login_id: row.sender_login_id,
    sender_name: row.sender_name,
    sender_role: row.sender_role,
    body: row.body ?? '',
    reply_to_id: row.reply_to_id,
    reply_preview: row.reply_preview,
    reply_sender_name: row.reply_sender_name,
    created_at: row.created_at,
    attachments: ((row.attachments ?? []) as AttachmentItem[]).map((a) => ({
      ...a,
      downloads: (a.downloads ?? []) as AttachmentDownloadReceipt[],
    })),
    delivery_status: 'sent',
  }));

  return attachLocalFlags(normalized, user.role === 'admin');
}

export async function uploadQueuedMessage(
  item: QueuedMessage,
  onProgress: (percent: number) => void
): Promise<ChatMessage> {
  if (isEffectivelyOffline()) {
    throw new Error('Offline — waiting for signal.');
  }

  if (!IS_LIVE_MODE || !supabase) {
    // Simulate quick progressive upload in Demo Mode
    const totalSteps = Math.max(2, item.files.length * 2);
    for (let i = 1; i <= totalSteps; i++) {
      await new Promise((r) => setTimeout(r, 180));
      if (isEffectivelyOffline()) throw new Error('Signal lost while uploading.');
      onProgress(Math.round((i / totalSteps) * 100));
    }

    const now = new Date().toISOString();
    const attachments: AttachmentItem[] = [];
    for (const f of item.files) {
      await idbPut<StoredBlobRecord>('demo_files', {
        id: f.id,
        file_name: f.name,
        mime_type: f.mime_type,
        size_bytes: f.size_bytes,
        blob: f.blob,
        saved_at: now,
      });
      attachments.push({
        id: f.id,
        message_id: item.id,
        file_name: f.name,
        mime_type: f.mime_type,
        file_kind: f.file_kind,
        size_bytes: f.size_bytes,
        storage_path: `${item.owner_id}/${item.id}/${sanitizeFileName(f.name)}`,
        cloud_purged: false,
        created_at: now,
        downloads: [],
      });
    }

    const msg: ChatMessage = {
      id: item.id,
      sender_id: item.owner_id,
      sender_login_id: item.owner_login_id,
      sender_name: item.owner_name,
      sender_role: item.owner_role,
      body: item.body,
      reply_to_id: item.reply_to_id ?? null,
      reply_preview: item.reply_preview ?? null,
      reply_sender_name: item.reply_sender_name ?? null,
      created_at: now,
      attachments,
      delivery_status: 'sent',
    };

    await idbPut('demo_messages', msg);
    return msg;
  }

  // Live Supabase Mode: insert message row first, then upload each attachment
  const { data: inserted, error: msgErr } = await supabase
    .from('messages')
    .insert({
      id: item.id,
      sender_id: item.owner_id,
      sender_login_id: item.owner_login_id,
      sender_name: item.owner_name,
      sender_role: item.owner_role,
      body: item.body,
      reply_to_id: item.reply_to_id ?? null,
      reply_preview: item.reply_preview ?? null,
      reply_sender_name: item.reply_sender_name ?? null,
    })
    .select('*')
    .single();

  if (msgErr && !msgErr.message.toLowerCase().includes('duplicate')) {
    throw new Error(msgErr.message);
  }

  const totalFiles = item.files.length;
  const createdAttachments: AttachmentItem[] = [];

  for (let i = 0; i < totalFiles; i++) {
    const f = item.files[i];
    const safeName = sanitizeFileName(f.name);
    const storagePath = `${item.owner_id}/${item.id}/${f.id}_${safeName}`;

    const { error: uploadErr } = await supabase.storage
      .from('attachments')
      .upload(storagePath, f.blob, {
        contentType: f.mime_type || 'application/octet-stream',
        upsert: true,
      });

    if (uploadErr) throw new Error(`Failed uploading ${f.name}: ${uploadErr.message}`);

    const { data: attRow, error: attErr } = await supabase
      .from('attachments')
      .upsert({
        id: f.id,
        message_id: item.id,
        file_name: f.name,
        mime_type: f.mime_type || 'application/octet-stream',
        file_kind: f.file_kind,
        size_bytes: f.size_bytes,
        storage_path: storagePath,
      })
      .select('*')
      .single();

    if (attErr) throw new Error(attErr.message);

    createdAttachments.push({
      ...(attRow as AttachmentItem),
      downloads: [],
    });
    onProgress(Math.round(((i + 1) / totalFiles) * 100));
  }

  onProgress(100);
  return {
    id: inserted?.id ?? item.id,
    sender_id: inserted?.sender_id ?? item.owner_id,
    sender_login_id: inserted?.sender_login_id ?? item.owner_login_id,
    sender_name: inserted?.sender_name ?? item.owner_name,
    sender_role: inserted?.sender_role ?? item.owner_role,
    body: inserted?.body ?? item.body,
    reply_to_id: inserted?.reply_to_id ?? item.reply_to_id ?? null,
    reply_preview: inserted?.reply_preview ?? item.reply_preview ?? null,
    reply_sender_name: inserted?.reply_sender_name ?? item.reply_sender_name ?? null,
    created_at: inserted?.created_at ?? new Date().toISOString(),
    attachments: createdAttachments,
    delivery_status: 'sent',
  };
}

export async function downloadAttachmentBlob(att: AttachmentItem): Promise<Blob | null> {
  if (att.cloud_purged) return null;

  if (!IS_LIVE_MODE || !supabase) {
    const rec = await idbGet<StoredBlobRecord>('demo_files', att.id);
    return rec?.blob ?? null;
  }

  const { data, error } = await supabase.storage.from('attachments').download(att.storage_path);
  if (error || !data) {
    throw new Error(error?.message || 'Unable to download attachment.');
  }
  return data;
}

export async function recordAdminDownloadReceipt(
  att: AttachmentItem,
  admin: UserProfile
): Promise<void> {
  const now = new Date().toISOString();
  const receipt: AttachmentDownloadReceipt = {
    attachment_id: att.id,
    admin_id: admin.id,
    admin_login_id: admin.login_id,
    admin_name: admin.display_name,
    downloaded_at: now,
  };

  if (!IS_LIVE_MODE || !supabase) {
    const msg = await idbGet<ChatMessage>('demo_messages', att.message_id);
    if (!msg) return;
    const updated: ChatMessage = {
      ...msg,
      attachments: msg.attachments.map((a) => {
        if (a.id !== att.id) return a;
        if (a.downloads.some((d) => d.admin_id === admin.id)) return a;
        return { ...a, downloads: [...a.downloads, receipt] };
      }),
    };
    await idbPut('demo_messages', updated);
    return;
  }

  await supabase.from('attachment_downloads').upsert({
    attachment_id: att.id,
    admin_id: admin.id,
    admin_login_id: admin.login_id,
    admin_name: admin.display_name,
    downloaded_at: now,
  });
}

export async function freeAttachmentFromCloud(
  att: AttachmentItem,
  admin: UserProfile
): Promise<void> {
  const now = new Date().toISOString();

  if (!IS_LIVE_MODE || !supabase) {
    await idbDelete('demo_files', att.id);
    const msg = await idbGet<ChatMessage>('demo_messages', att.message_id);
    if (msg) {
      const updated: ChatMessage = {
        ...msg,
        attachments: msg.attachments.map((a) =>
          a.id === att.id
            ? {
                ...a,
                cloud_purged: true,
                cloud_purged_at: now,
                cloud_purged_by: admin.id,
                cloud_purged_by_name: admin.display_name,
              }
            : a
        ),
      };
      await idbPut('demo_messages', updated);
    }
    return;
  }

  const { error: rmErr } = await supabase.storage.from('attachments').remove([att.storage_path]);
  if (rmErr) throw new Error(rmErr.message);

  const { error: rpcErr } = await supabase.rpc('mark_attachment_cloud_purged', {
    p_attachment_id: att.id,
  });
  if (rpcErr) throw new Error(rpcErr.message);
}

/** Delete all group chat messages (and optionally purge their files from cloud storage). */
export async function clearAllGroupMessages(
  messages: ChatMessage[],
  purgeCloudFiles = true
): Promise<void> {
  if (!IS_LIVE_MODE || !supabase) {
    await idbClear('demo_messages');
    if (purgeCloudFiles) {
      await idbClear('demo_files');
    }
    return;
  }

  if (purgeCloudFiles) {
    const paths = messages.flatMap((m) =>
      m.attachments.filter((a) => !a.cloud_purged).map((a) => a.storage_path)
    );
    // Remove storage objects in batches of 50
    for (let i = 0; i < paths.length; i += 50) {
      const chunk = paths.slice(i, i + 50);
      await supabase.storage.from('attachments').remove(chunk);
    }
  }

  const { error } = await supabase
    .from('messages')
    .delete()
    .not('id', 'is', null);

  if (error) {
    throw new Error(
      error.message ||
        'Permission denied. Run the messages_admin_delete RLS policy in Supabase SQL Editor.'
    );
  }
}

// ---------------------------------------------------------------------------
// Team / Account Management (Admin Only)
// ---------------------------------------------------------------------------

export async function fetchTeamMembers(): Promise<UserProfile[]> {
  if (!IS_LIVE_MODE || !supabase) {
    await ensureDemoSeeded();
    const users = await idbGetAll<DemoUserRecord>('demo_users');
    return users
      .map(stripDemoUser)
      .sort((a, b) => a.role.localeCompare(b.role) || a.login_id.localeCompare(b.login_id));
  }

  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .order('role', { ascending: true })
    .order('login_id', { ascending: true });

  if (error) throw new Error(error.message);
  return (data ?? []) as UserProfile[];
}

export async function createTeamMember(input: {
  login_id: string;
  display_name: string;
  role: UserRole;
  password: string;
}): Promise<UserProfile> {
  const login_id = normalizeLoginId(input.login_id);
  const display_name = input.display_name.trim();
  const password = input.password;

  if (!/^[A-Z0-9._-]{3,32}$/.test(login_id)) {
    throw new Error('ID must be 3-32 characters (letters, numbers, ., _, -).');
  }
  if (!display_name) throw new Error('Name is required.');
  if (password.length < 6) throw new Error('Password must be at least 6 characters.');

  if (!IS_LIVE_MODE || !supabase) {
    const existing = await idbGetAll<DemoUserRecord>('demo_users');
    if (existing.some((u) => u.login_id === login_id)) {
      throw new Error(`ID "${login_id}" already exists.`);
    }
    const salt = randomSalt();
    const rec: DemoUserRecord = {
      id: randomId(),
      login_id,
      display_name,
      role: input.role,
      active: true,
      created_at: new Date().toISOString(),
      salt,
      password_hash: await hashSecret(password, salt),
    };
    await idbPut('demo_users', rec);
    return stripDemoUser(rec);
  }

  const { data, error } = await supabase.functions.invoke('manage-users', {
    body: {
      action: 'create_user',
      login_id,
      display_name,
      role: input.role,
      password,
    },
  });
  if (error) throw new Error(error.message || 'Could not create user. Is manage-users Edge Function deployed?');
  if (data?.error) throw new Error(data.error);
  return data.profile as UserProfile;
}

export async function setTeamMemberActive(
  userId: string,
  active: boolean,
  currentAdminId: string
): Promise<UserProfile> {
  if (userId === currentAdminId && !active) {
    throw new Error('You cannot disable your own account.');
  }

  if (!IS_LIVE_MODE || !supabase) {
    const existing = await idbGet<DemoUserRecord>('demo_users', userId);
    if (!existing) throw new Error('User not found.');
    const updated: DemoUserRecord = {
      ...existing,
      active,
      updated_at: new Date().toISOString(),
    };
    await idbPut('demo_users', updated);
    return stripDemoUser(updated);
  }

  const { data, error } = await supabase.functions.invoke('manage-users', {
    body: { action: 'set_active', user_id: userId, active },
  });
  if (error) throw new Error(error.message);
  if (data?.error) throw new Error(data.error);
  return data.profile as UserProfile;
}

export async function resetTeamMemberPassword(userId: string, newPassword: string): Promise<void> {
  if (newPassword.length < 6) {
    throw new Error('New password must be at least 6 characters.');
  }

  if (!IS_LIVE_MODE || !supabase) {
    const existing = await idbGet<DemoUserRecord>('demo_users', userId);
    if (!existing) throw new Error('User not found.');
    const salt = randomSalt();
    const updated: DemoUserRecord = {
      ...existing,
      salt,
      password_hash: await hashSecret(newPassword, salt),
      updated_at: new Date().toISOString(),
    };
    await idbPut('demo_users', updated);
    return;
  }

  const { data, error } = await supabase.functions.invoke('manage-users', {
    body: { action: 'reset_password', user_id: userId, new_password: newPassword },
  });
  if (error) throw new Error(error.message);
  if (data?.error) throw new Error(data.error);
}
