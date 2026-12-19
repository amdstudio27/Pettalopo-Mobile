-- Personal notifications and database-enforced Admin Utama / Admin 2.
-- The existing verified primary administrator is retained as the immutable authority.
alter table public.member_profiles
  add column if not exists admin_level text,
  add column if not exists admin_previous_role text;

alter table public.member_profiles
  drop constraint if exists member_profiles_admin_level_check,
  add constraint member_profiles_admin_level_check
    check (admin_level is null or admin_level in ('utama', 'kedua')),
  drop constraint if exists member_profiles_admin_previous_role_check,
  add constraint member_profiles_admin_previous_role_check
    check (admin_previous_role is null or admin_previous_role in ('member', 'dewan', 'pembina'));

create table if not exists public.ambalan_admin_control (
  singleton boolean primary key default true check (singleton),
  primary_admin_id uuid not null references auth.users(id)
);
alter table public.ambalan_admin_control enable row level security;
revoke all on public.ambalan_admin_control from anon, authenticated;

alter table public.member_profiles disable trigger protect_member_profile_fields_trigger;

do $block$
declare
  v_primary_id uuid;
  v_count integer;
begin
  select count(*) into v_count
  from public.member_profiles
  where lower(email) = 'amirmadda10@gmail.com'
    and role = 'admin'
    and member_status = 'active';
  if v_count <> 1 then
    raise exception 'Expected exactly one active primary administrator account; found %', v_count;
  end if;
  select id into v_primary_id
  from public.member_profiles
  where lower(email) = 'amirmadda10@gmail.com'
    and role = 'admin'
    and member_status = 'active';

  insert into public.ambalan_admin_control(singleton, primary_admin_id)
  values (true, v_primary_id)
  on conflict (singleton) do update
    set primary_admin_id = excluded.primary_admin_id;

  update public.member_profiles
  set admin_level = 'utama', admin_previous_role = null
  where id = v_primary_id;

  update public.member_profiles
  set admin_level = null, admin_previous_role = null
  where id <> v_primary_id and admin_level = 'utama';
end;
$block$;

alter table public.member_profiles enable trigger protect_member_profile_fields_trigger;

alter table public.member_profiles
  drop constraint if exists member_profiles_admin_level_role_check,
  add constraint member_profiles_admin_level_role_check
    check (
      (role = 'admin' and admin_level is not null and admin_level in ('utama', 'kedua'))
      or (role <> 'admin' and admin_level is null)
    );

create unique index if not exists member_profiles_one_primary_admin
  on public.member_profiles(admin_level) where admin_level = 'utama';
create unique index if not exists member_profiles_one_secondary_admin
  on public.member_profiles(admin_level) where admin_level = 'kedua';

create or replace function private.is_primary_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.ambalan_admin_control c
    join public.member_profiles p on p.id = c.primary_admin_id
    join auth.users u on u.id = p.id
    where c.singleton = true
      and p.id = (select auth.uid())
      and p.role = 'admin'
      and p.admin_level = 'utama'
      and p.member_status = 'active'
      and u.email_confirmed_at is not null
  );
$$;
revoke all on function private.is_primary_admin() from public, anon;
grant execute on function private.is_primary_admin() to authenticated;

create or replace function private.prevent_unmanaged_member_role_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.role <> 'member'
      and (new.id is distinct from (select primary_admin_id from public.ambalan_admin_control where singleton = true)
        or new.admin_level is distinct from 'utama') then
      raise exception 'Only the configured primary administrator can create an administrator account.';
    end if;
  elsif new.role is distinct from old.role then
    if new.role = 'admin' and (new.admin_level is null or new.admin_level not in ('utama', 'kedua')) then
      raise exception 'An administrator role must be assigned through Admin Utama controls.';
    end if;
    if new.role = 'admin' or old.role = 'admin' then
      if not private.is_primary_admin() then
        raise exception 'Only Admin Utama can appoint, replace, or revoke Admin 2.';
      end if;
    elsif not private.is_admin() then
      raise exception 'Only an active Admin can change account roles.';
    end if;
  end if;
  return new;
end;
$$;

create or replace function private.protect_member_profile_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (new.admin_level is distinct from old.admin_level
      or new.admin_previous_role is distinct from old.admin_previous_role)
      and not private.is_primary_admin() then
    raise exception 'Only Admin Utama can change administrator assignment.';
  end if;

  if new.role = 'admin' and new.admin_level is null then
    raise exception 'An administrator account must be Admin Utama or Admin 2.';
  end if;
  if new.admin_level = 'kedua' and new.role <> 'admin' then
    raise exception 'Admin 2 must retain the administrator role.';
  end if;
  if new.admin_level = 'utama'
    and new.id is distinct from (select primary_admin_id from public.ambalan_admin_control where singleton = true) then
    raise exception 'Only the configured primary administrator can hold Admin Utama.';
  end if;
  if old.admin_level = 'utama'
    and (new.role <> 'admin' or new.admin_level <> 'utama' or new.member_status <> 'active') then
    raise exception 'The primary administrator identity cannot be changed or suspended.';
  end if;

  if old.admin_level is not null and not private.is_primary_admin() then
    if new.role is distinct from old.role
      or new.member_status is distinct from old.member_status
      or new.email is distinct from old.email then
      raise exception 'Only Admin Utama can change an administrator account.';
    end if;
  end if;

  if (select auth.uid()) = old.id and not private.is_admin() then
    if new.role is distinct from old.role
      or new.member_status is distinct from old.member_status
      or new.member_type is distinct from old.member_type
      or new.nia is distinct from old.nia
      or new.approved_at is distinct from old.approved_at
      or new.approved_by is distinct from old.approved_by
      or new.email is distinct from old.email then
      raise exception 'Protected member identity and approval fields can only be changed by an active Admin.';
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.set_admin_two(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_primary_id uuid;
  v_old_id uuid;
  v_target_role text;
  v_target_status text;
begin
  if not private.is_primary_admin() then
    raise exception 'Only Admin Utama can appoint Admin 2.';
  end if;
  select primary_admin_id into v_primary_id
  from public.ambalan_admin_control where singleton = true;
  if p_user_id is null or p_user_id = v_primary_id then
    raise exception 'Pilih anggota aktif selain Admin Utama.';
  end if;

  select id into v_old_id from public.member_profiles where admin_level = 'kedua';
  select role, member_status into v_target_role, v_target_status
  from public.member_profiles where id = p_user_id for update;
  if not found or v_target_status <> 'active' then
    raise exception 'Admin 2 harus dipilih dari akun anggota yang sudah aktif.';
  end if;
  if v_target_role = 'admin' and p_user_id <> v_old_id then
    raise exception 'Akun tersebut sudah memiliki peran Admin.';
  end if;

  if v_old_id is not null and v_old_id <> p_user_id then
    update public.member_profiles
      set role = coalesce(admin_previous_role, 'member'),
          admin_level = null,
          admin_previous_role = null
      where id = v_old_id;
  end if;

  update public.member_profiles
    set admin_previous_role = case when role = 'admin' then admin_previous_role else role end,
        role = 'admin',
        admin_level = 'kedua'
    where id = p_user_id;

  update public.public_members
    set role = 'admin', is_dewan = false, dewan_jabatan = ''
    where uid = p_user_id;
end;
$$;

create or replace function public.revoke_admin_two()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old_id uuid;
  v_restore_role text;
begin
  if not private.is_primary_admin() then
    raise exception 'Only Admin Utama can revoke Admin 2.';
  end if;
  select id, coalesce(admin_previous_role, 'member')
    into v_old_id, v_restore_role
    from public.member_profiles where admin_level = 'kedua' for update;
  if v_old_id is null then
    return;
  end if;

  update public.member_profiles
    set role = v_restore_role,
        admin_level = null,
        admin_previous_role = null
    where id = v_old_id;

  update public.public_members
    set role = case when v_restore_role = 'dewan' then 'dewan' else 'anggota' end,
        is_dewan = (v_restore_role = 'dewan'),
        dewan_jabatan = case when v_restore_role = 'dewan' then dewan_jabatan else '' end
    where uid = v_old_id;
end;
$$;
revoke all on function public.set_admin_two(uuid) from public, anon, authenticated;
revoke all on function public.revoke_admin_two() from public, anon, authenticated;
grant execute on function public.set_admin_two(uuid) to authenticated;
grant execute on function public.revoke_admin_two() to authenticated;

alter table public.ambalan_notifications
  add column if not exists recipient_id uuid references auth.users(id) on delete cascade,
  add column if not exists read_at timestamptz;

drop policy if exists notifications_read_active on public.ambalan_notifications;
create policy notifications_read_recipient_or_admin
  on public.ambalan_notifications for select to authenticated
  using (recipient_id = (select auth.uid()));

drop policy if exists notifications_update_admin on public.ambalan_notifications;
create policy notifications_update_own_read_state
  on public.ambalan_notifications for update to authenticated
  using (recipient_id = (select auth.uid()))
  with check (recipient_id = (select auth.uid()));

create or replace function private.handle_member_role_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_title text;
  v_desc text;
  v_id text;
  v_now_ms bigint;
begin
  if old.role is not distinct from new.role then
    return new;
  end if;

  if new.role = 'dewan' and old.role <> 'dewan' then
    v_title := 'Selamat, Anda menjadi Dewan Ambalan';
    v_desc := 'Selamat, Anda sekarang adalah Dewan Ambalan. Anda dapat mengakses Ruang Kerja Dewan Ambalan melalui aplikasi Pettalopo.';
  elsif old.role = 'dewan' and new.role <> 'dewan' then
    v_title := 'Masa Tugas Dewan Ambalan Berakhir';
    v_desc := 'Terima kasih atas dedikasinya selama menjadi Dewan Ambalan. Sekarang Anda bukan lagi Dewan, sehingga fitur Ruang Kerja Dewan Ambalan tidak dapat lagi diakses.';
  else
    return new;
  end if;

  update public.public_members pm
    set role = case when new.role = 'dewan' then 'dewan' when new.role = 'admin' then 'admin' else 'anggota' end,
        is_dewan = (new.role = 'dewan'),
        dewan_jabatan = case
          when new.role = 'dewan' then coalesce(
            (select nullif(btrim(p.profile_data ->> 'dewanJabatan'), '') from public.member_profiles p where p.id = new.id),
            pm.dewan_jabatan
          )
          else ''
        end
    where pm.uid = new.id;

  v_id := 'status-' || gen_random_uuid()::text;
  v_now_ms := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
  insert into public.ambalan_notifications(id, recipient_id, read_at, payload, created_at_number)
  values (
    v_id,
    new.id,
    null,
    jsonb_build_object(
      'id', v_id,
      'title', v_title,
      'desc', v_desc,
      'time', 'Baru saja',
      'unread', true,
      'type', 'general',
      'createdAtNumber', v_now_ms
    ),
    v_now_ms
  );

  return new;
end;
$$;

drop trigger if exists notify_member_role_change on public.member_profiles;
create trigger notify_member_role_change
  after update of role on public.member_profiles
  for each row execute function private.handle_member_role_notification();

-- Keep notification creation restricted to administrators; the role-change trigger
-- runs as its table owner and does not need a client INSERT policy.
