-- Pettalopo Mobile: Supabase-only member system and application data
-- Admin bootstrap is restricted to the one configured, verified email identity.
create schema if not exists private;

create table if not exists public.member_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null default '',
  member_status text not null default 'pending'
    check (member_status in ('pending','active','rejected','inactive','suspended')),
  role text not null default 'member'
    check (role in ('member','dewan','admin')),
  member_type text not null default 'anggota_ambalan'
    check (member_type in ('anggota_ambalan','purna_ambalan')),
  nia text unique,
  profile_data jsonb not null default '{}'::jsonb,
  approved_at timestamptz,
  approved_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.public_members (
  uid uuid primary key references public.member_profiles(id) on delete cascade,
  nama text not null default '',
  nama_lengkap text not null default '',
  gudep text not null default '',
  satuan text not null default '',
  tingkat text not null default '',
  sangga text not null default '',
  jabatan text not null default '',
  foto text not null default '',
  foto_url text not null default '',
  role text not null default 'anggota' check (role in ('anggota','dewan','admin')),
  is_dewan boolean not null default false,
  dewan_jabatan text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists public.program_kerja (
  id text primary key,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.attendance_sessions (
  id text primary key,
  payload jsonb not null default '{}'::jsonb,
  is_open boolean not null default false,
  opened_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table if not exists public.attendance_records (
  id text primary key,
  session_id text not null references public.attendance_sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists attendance_records_session_id_idx on public.attendance_records(session_id);
create index if not exists attendance_records_user_id_idx on public.attendance_records(user_id);

create table if not exists public.ambalan_chats (
  id text primary key,
  sender_id uuid not null references auth.users(id) on delete cascade,
  payload jsonb not null default '{}'::jsonb,
  created_at_number bigint not null default 0
);

create index if not exists ambalan_chats_created_at_number_idx on public.ambalan_chats(created_at_number);

create table if not exists public.active_kegiatan (
  id text primary key,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.kegiatan_evaluations (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  payload jsonb not null default '{}'::jsonb,
  evaluation_timestamp bigint not null default 0
);

create table if not exists public.ambalan_notifications (
  id text primary key,
  payload jsonb not null default '{}'::jsonb,
  created_at_number bigint not null default 0
);

create table if not exists public.ambalan_config (
  config_key text primary key,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

create table if not exists public.ambalan_profile (
  id text primary key,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

create table if not exists public.materi_belajar (
  id text primary key,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.member_profiles p
    where p.id = (select auth.uid())
      and p.role = 'admin'
      and p.member_status = 'active'
  ) and exists (
    select 1 from auth.users u
    where u.id = (select auth.uid()) and u.email_confirmed_at is not null
  );
$$;

create or replace function private.is_active_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.member_profiles p
    where p.id = (select auth.uid())
      and p.member_status = 'active'
  ) and exists (
    select 1 from auth.users u
    where u.id = (select auth.uid()) and u.email_confirmed_at is not null
  );
$$;

revoke all on function private.is_admin() from public, anon;
revoke all on function private.is_active_member() from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.is_admin() to authenticated;
grant execute on function private.is_active_member() to authenticated;

create or replace function private.bootstrap_member_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  is_primary_admin boolean;
  profile_name text;
begin
  is_primary_admin := lower(coalesce(new.email, '')) = 'amirmadda10@gmail.com';
  profile_name := coalesce(
    nullif(new.raw_user_meta_data ->> 'full_name', ''),
    nullif(new.raw_user_meta_data ->> 'name', ''),
    split_part(coalesce(new.email, ''), '@', 1)
  );

  insert into public.member_profiles (
    id, email, full_name, member_status, role, member_type
  ) values (
    new.id,
    coalesce(new.email, ''),
    profile_name,
    case when is_primary_admin then 'active' else 'pending' end,
    case when is_primary_admin then 'admin' else 'member' end,
    'anggota_ambalan'
  )
  on conflict (id) do nothing;

  insert into public.public_members (uid, nama, nama_lengkap, role)
  values (new.id, profile_name, profile_name, case when is_primary_admin then 'admin' else 'anggota' end)
  on conflict (uid) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_pettalopo on auth.users;
create trigger on_auth_user_created_pettalopo
  after insert on auth.users
  for each row execute function private.bootstrap_member_profile();

create or replace function private.protect_member_profile_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) = old.id and not private.is_admin() then
    if new.role is distinct from old.role
      or new.member_status is distinct from old.member_status
      or new.nia is distinct from old.nia
      or new.approved_at is distinct from old.approved_at
      or new.approved_by is distinct from old.approved_by
      or new.email is distinct from old.email then
      raise exception 'Protected membership fields can only be changed by Admin Utama';
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists protect_member_profile_fields_trigger on public.member_profiles;
create trigger protect_member_profile_fields_trigger
  before update on public.member_profiles
  for each row execute function private.protect_member_profile_fields();

create or replace function private.protect_public_member_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) = old.uid and not private.is_admin() then
    if new.role is distinct from old.role
      or new.is_dewan is distinct from old.is_dewan
      or new.dewan_jabatan is distinct from old.dewan_jabatan then
      raise exception 'Role and Dewan assignment can only be changed by Admin Utama';
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists protect_public_member_fields_trigger on public.public_members;
create trigger protect_public_member_fields_trigger
  before update on public.public_members
  for each row execute function private.protect_public_member_fields();

alter table public.member_profiles enable row level security;
alter table public.public_members enable row level security;
alter table public.program_kerja enable row level security;
alter table public.attendance_sessions enable row level security;
alter table public.attendance_records enable row level security;
alter table public.ambalan_chats enable row level security;
alter table public.active_kegiatan enable row level security;
alter table public.kegiatan_evaluations enable row level security;
alter table public.ambalan_notifications enable row level security;
alter table public.ambalan_config enable row level security;
alter table public.ambalan_profile enable row level security;
alter table public.materi_belajar enable row level security;

grant select, insert, update on public.member_profiles to authenticated;
grant select, insert, update, delete on public.public_members to authenticated;
grant select, insert, update, delete on public.program_kerja to authenticated;
grant select, insert, update, delete on public.attendance_sessions to authenticated;
grant select, insert, update, delete on public.attendance_records to authenticated;
grant select, insert, update, delete on public.ambalan_chats to authenticated;
grant select, insert, update, delete on public.active_kegiatan to authenticated;
grant select, insert, update, delete on public.kegiatan_evaluations to authenticated;
grant select, insert, update, delete on public.ambalan_notifications to authenticated;
grant select, insert, update, delete on public.ambalan_config to authenticated;
grant select, insert, update, delete on public.ambalan_profile to authenticated;
grant select, insert, update, delete on public.materi_belajar to authenticated;

create policy "profiles_read_own_or_admin" on public.member_profiles
for select to authenticated
using (id = (select auth.uid()) or (select private.is_admin()));
create policy "profiles_insert_self_pending" on public.member_profiles
for insert to authenticated
with check (
  id = (select auth.uid())
  and role = 'member'
  and member_status = 'pending'
  and nia is null
);
create policy "profiles_update_self_safe" on public.member_profiles
for update to authenticated
using (id = (select auth.uid()) or (select private.is_admin()))
with check (id = (select auth.uid()) or (select private.is_admin()));

create policy "public_members_read_active" on public.public_members
for select to authenticated
using ((select private.is_active_member()) or (select private.is_admin()));
create policy "public_members_insert_self" on public.public_members
for insert to authenticated
with check (uid = (select auth.uid()) and role = 'anggota' and not is_dewan);
create policy "public_members_update_self_or_admin" on public.public_members
for update to authenticated
using (uid = (select auth.uid()) or (select private.is_admin()))
with check (uid = (select auth.uid()) or (select private.is_admin()));
create policy "public_members_delete_admin" on public.public_members
for delete to authenticated using ((select private.is_admin()));

create policy "program_kerja_read_active" on public.program_kerja
for select to authenticated using ((select private.is_active_member()) or (select private.is_admin()));
create policy "program_kerja_write_admin" on public.program_kerja
for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "attendance_sessions_read_active" on public.attendance_sessions
for select to authenticated using ((select private.is_active_member()) or (select private.is_admin()));
create policy "attendance_sessions_write_admin" on public.attendance_sessions
for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "attendance_records_read_owner_admin" on public.attendance_records
for select to authenticated using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy "attendance_records_insert_owner" on public.attendance_records
for insert to authenticated with check (user_id = (select auth.uid()) and (select private.is_active_member()));
create policy "attendance_records_update_owner_admin" on public.attendance_records
for update to authenticated
using (user_id = (select auth.uid()) or (select private.is_admin()))
with check (user_id = (select auth.uid()) or (select private.is_admin()));
create policy "attendance_records_delete_admin" on public.attendance_records
for delete to authenticated using ((select private.is_admin()));

create policy "chats_read_active" on public.ambalan_chats
for select to authenticated using ((select private.is_active_member()) or (select private.is_admin()));
create policy "chats_insert_self" on public.ambalan_chats
for insert to authenticated with check (sender_id = (select auth.uid()) and (select private.is_active_member()));
create policy "chats_update_sender_or_admin" on public.ambalan_chats
for update to authenticated
using (sender_id = (select auth.uid()) or (select private.is_admin()))
with check (sender_id = (select auth.uid()) or (select private.is_admin()));
create policy "chats_delete_admin" on public.ambalan_chats
for delete to authenticated using ((select private.is_admin()));

create policy "active_kegiatan_read_active" on public.active_kegiatan
for select to authenticated using ((select private.is_active_member()) or (select private.is_admin()));
create policy "active_kegiatan_write_admin" on public.active_kegiatan
for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "evaluations_read_owner_admin" on public.kegiatan_evaluations
for select to authenticated using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy "evaluations_insert_self" on public.kegiatan_evaluations
for insert to authenticated with check (user_id = (select auth.uid()) and (select private.is_active_member()));
create policy "evaluations_update_owner_admin" on public.kegiatan_evaluations
for update to authenticated
using (user_id = (select auth.uid()) or (select private.is_admin()))
with check (user_id = (select auth.uid()) or (select private.is_admin()));
create policy "evaluations_delete_admin" on public.kegiatan_evaluations
for delete to authenticated using ((select private.is_admin()));

create policy "notifications_read_active" on public.ambalan_notifications
for select to authenticated using ((select private.is_active_member()) or (select private.is_admin()));
create policy "notifications_write_admin" on public.ambalan_notifications
for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "config_read_active" on public.ambalan_config
for select to authenticated using ((select private.is_active_member()) or (select private.is_admin()));
create policy "config_write_admin" on public.ambalan_config
for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "ambalan_profile_read_active" on public.ambalan_profile
for select to authenticated using ((select private.is_active_member()) or (select private.is_admin()));
create policy "ambalan_profile_write_admin" on public.ambalan_profile
for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "materi_read_active" on public.materi_belajar
for select to authenticated using ((select private.is_active_member()) or (select private.is_admin()));
create policy "materi_write_admin" on public.materi_belajar
for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

-- The initial admin's public directory row is created only by the auth bootstrap trigger.
