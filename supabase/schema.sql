-- AELIOS Supabase Schema (Free Tier Compatible)
-- Run this entire file in Supabase Dashboard -> SQL Editor -> New Query.

create extension if not exists pgcrypto;

-- 1. Profiles (mapped 1:1 to auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  login_id text unique not null,
  display_name text not null,
  role text not null check (role in ('admin', 'employee')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Employee Session Boundary (enforces blank slate after explicit Logout)
create table if not exists public.employee_sessions (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  session_started_at timestamptz,
  updated_at timestamptz not null default now()
);

-- 3. Shared Group Messages (employees + admins together)
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id),
  sender_login_id text not null,
  sender_name text not null,
  sender_role text not null check (sender_role in ('admin', 'employee')),
  body text not null default '',
  reply_to_id uuid references public.messages(id) on delete set null,
  reply_preview text,
  reply_sender_name text,
  created_at timestamptz not null default now()
);

create index if not exists idx_messages_created_at on public.messages (created_at desc);

-- 4. Attachments (up to 10 MB per file, multiple per message)
create table if not exists public.attachments (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages(id) on delete cascade,
  file_name text not null,
  mime_type text not null,
  file_kind text not null check (file_kind in ('photo', 'video', 'pdf', 'other')),
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 10485760),
  storage_path text not null unique,
  cloud_purged boolean not null default false,
  cloud_purged_at timestamptz,
  cloud_purged_by uuid references public.profiles(id),
  cloud_purged_by_name text,
  created_at timestamptz not null default now()
);

create index if not exists idx_attachments_message_id on public.attachments (message_id);
create index if not exists idx_attachments_cloud_purged on public.attachments (cloud_purged);

-- 5. Per-Admin Local Download Tracking
create table if not exists public.attachment_downloads (
  attachment_id uuid not null references public.attachments(id) on delete cascade,
  admin_id uuid not null references public.profiles(id) on delete cascade,
  admin_login_id text not null,
  admin_name text not null,
  downloaded_at timestamptz not null default now(),
  primary key (attachment_id, admin_id)
);

-- ---------------------------------------------------------------------------
-- Helper functions (SECURITY DEFINER avoids recursive RLS policies)
-- ---------------------------------------------------------------------------

create or replace function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and active = true
  );
$$;

create or replace function public.is_active_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin' and active = true
  );
$$;

create or replace function public.current_employee_session_start()
returns timestamptz
language sql
stable
security definer
set search_path = public
as $$
  select session_started_at
  from public.employee_sessions
  where user_id = (select auth.uid());
$$;

-- Called ONLY on a fresh login (never on app restart / kill!)
create or replace function public.start_employee_session()
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
  v_now timestamptz := now();
begin
  if v_uid is null or not public.is_active_user() then
    raise exception 'Account is inactive or unauthorized';
  end if;

  insert into public.employee_sessions (user_id, session_started_at, updated_at)
  values (v_uid, v_now, v_now)
  on conflict (user_id)
  do update set session_started_at = v_now, updated_at = v_now;

  return v_now;
end;
$$;

-- Called ONLY when employee explicitly taps Logout
create or replace function public.end_employee_session()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'Unauthorized';
  end if;

  insert into public.employee_sessions (user_id, session_started_at, updated_at)
  values (v_uid, null, now())
  on conflict (user_id)
  do update set session_started_at = null, updated_at = now();
end;
$$;

-- Marks an attachment as purged from cloud storage after an admin confirms deletion
create or replace function public.mark_attachment_cloud_purged(p_attachment_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
  v_admin_name text;
begin
  if v_uid is null or not public.is_active_admin() then
    raise exception 'Admin permission required';
  end if;

  select display_name into v_admin_name from public.profiles where id = v_uid;

  update public.attachments
  set
    cloud_purged = true,
    cloud_purged_at = now(),
    cloud_purged_by = v_uid,
    cloud_purged_by_name = coalesce(v_admin_name, 'Admin')
  where id = p_attachment_id;
end;
$$;

-- Restrict SECURITY DEFINER functions so anon/public cannot call them
revoke execute on function public.is_active_user() from public, anon;
revoke execute on function public.is_active_admin() from public, anon;
revoke execute on function public.current_employee_session_start() from public, anon;
revoke execute on function public.start_employee_session() from public, anon;
revoke execute on function public.end_employee_session() from public, anon;
revoke execute on function public.mark_attachment_cloud_purged(uuid) from public, anon;

grant execute on function public.is_active_user() to authenticated;
grant execute on function public.is_active_admin() to authenticated;
grant execute on function public.current_employee_session_start() to authenticated;
grant execute on function public.start_employee_session() to authenticated;
grant execute on function public.end_employee_session() to authenticated;
grant execute on function public.mark_attachment_cloud_purged(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security (RLS)
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.employee_sessions enable row level security;
alter table public.messages enable row level security;
alter table public.attachments enable row level security;
alter table public.attachment_downloads enable row level security;

-- Profiles: active authenticated users can read team roster; only admins update directly
drop policy if exists "profiles_select_active" on public.profiles;
create policy "profiles_select_active"
  on public.profiles for select
  to authenticated
  using (public.is_active_user() or id = (select auth.uid()));

drop policy if exists "profiles_admin_update" on public.profiles;
create policy "profiles_admin_update"
  on public.profiles for update
  to authenticated
  using (public.is_active_admin())
  with check (public.is_active_admin());

-- Employee sessions: user can view own session record; mutations go via RPC
drop policy if exists "sessions_select_own" on public.employee_sessions;
create policy "sessions_select_own"
  on public.employee_sessions for select
  to authenticated
  using (user_id = (select auth.uid()) or public.is_active_admin());

-- Messages:
--   Admins see ALL messages forever.
--   Employees ONLY see messages created >= their current login session start!
drop policy if exists "messages_select_role_scoped" on public.messages;
create policy "messages_select_role_scoped"
  on public.messages for select
  to authenticated
  using (
    public.is_active_admin()
    or (
      public.is_active_user()
      and public.current_employee_session_start() is not null
      and created_at >= public.current_employee_session_start()
    )
  );

drop policy if exists "messages_insert_active" on public.messages;
create policy "messages_insert_active"
  on public.messages for insert
  to authenticated
  with check (public.is_active_user() and sender_id = (select auth.uid()));

drop policy if exists "messages_admin_delete" on public.messages;
create policy "messages_admin_delete"
  on public.messages for delete
  to authenticated
  using (public.is_active_admin());

-- Attachments: follow the same visibility boundary as their parent message
drop policy if exists "attachments_select_role_scoped" on public.attachments;
create policy "attachments_select_role_scoped"
  on public.attachments for select
  to authenticated
  using (
    public.is_active_admin()
    or (
      public.is_active_user()
      and public.current_employee_session_start() is not null
      and exists (
        select 1 from public.messages m
        where m.id = attachments.message_id
          and m.created_at >= public.current_employee_session_start()
      )
    )
  );

drop policy if exists "attachments_insert_active" on public.attachments;
create policy "attachments_insert_active"
  on public.attachments for insert
  to authenticated
  with check (
    public.is_active_user()
    and exists (
      select 1 from public.messages m
      where m.id = attachments.message_id
        and m.sender_id = (select auth.uid())
    )
  );

drop policy if exists "attachments_admin_update" on public.attachments;
create policy "attachments_admin_update"
  on public.attachments for update
  to authenticated
  using (public.is_active_admin())
  with check (public.is_active_admin());

drop policy if exists "attachments_admin_delete" on public.attachments;
create policy "attachments_admin_delete"
  on public.attachments for delete
  to authenticated
  using (public.is_active_admin());

-- Attachment download receipts: visible to admins; inserted/updated by active admin for self
drop policy if exists "downloads_select_admin" on public.attachment_downloads;
create policy "downloads_select_admin"
  on public.attachment_downloads for select
  to authenticated
  using (public.is_active_admin());

drop policy if exists "downloads_insert_admin" on public.attachment_downloads;
create policy "downloads_insert_admin"
  on public.attachment_downloads for insert
  to authenticated
  with check (public.is_active_admin() and admin_id = (select auth.uid()));

drop policy if exists "downloads_update_admin" on public.attachment_downloads;
create policy "downloads_update_admin"
  on public.attachment_downloads for update
  to authenticated
  using (public.is_active_admin() and admin_id = (select auth.uid()))
  with check (public.is_active_admin() and admin_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Storage Bucket ('attachments', private, strict 10 MB per file limit)
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit)
values ('attachments', 'attachments', false, 10485760)
on conflict (id) do update set public = false, file_size_limit = 10485760;

drop policy if exists "storage_upload_active" on storage.objects;
create policy "storage_upload_active"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'attachments'
    and public.is_active_user()
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- Required for upsert: true on retries
drop policy if exists "storage_update_active" on storage.objects;
create policy "storage_update_active"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'attachments'
    and public.is_active_user()
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'attachments'
    and public.is_active_user()
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "storage_read_role_scoped" on storage.objects;
create policy "storage_read_role_scoped"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'attachments'
    and (
      public.is_active_admin()
      or (
        public.is_active_user()
        and public.current_employee_session_start() is not null
        and exists (
          select 1 from public.attachments a
          join public.messages m on m.id = a.message_id
          where a.storage_path = storage.objects.name
            and m.created_at >= public.current_employee_session_start()
        )
      )
    )
  );

drop policy if exists "storage_delete_admin" on storage.objects;
create policy "storage_delete_admin"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'attachments'
    and public.is_active_admin()
  );

-- ---------------------------------------------------------------------------
-- Realtime (live updates for active group feed & admin archive)
-- ---------------------------------------------------------------------------
do $$
begin
  alter publication supabase_realtime add table public.messages;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.attachments;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.attachment_downloads;
exception when duplicate_object then null;
end $$;
