-- Guest attendance is stored separately from authenticated member attendance.
create table if not exists public.attendance_guest_access (
  session_id text primary key references public.attendance_sessions(id) on delete cascade,
  token_hash text not null unique,
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
create table if not exists public.attendance_guest_records (
  id uuid primary key default gen_random_uuid(),
  session_id text not null references public.attendance_sessions(id) on delete cascade,
  full_name text not null check (char_length(btrim(full_name)) between 1 and 120),
  position text not null check (char_length(btrim(position)) between 1 and 100),
  phone text not null check (char_length(btrim(phone)) between 1 and 20),
  phone_normalized text not null,
  status text not null default 'Hadir' check (status = 'Hadir'),
  created_at timestamptz not null default now(),
  constraint attendance_guest_records_session_phone_unique unique (session_id, phone_normalized)
);
create index if not exists attendance_guest_records_session_created_idx
  on public.attendance_guest_records(session_id, created_at);
alter table public.attendance_guest_access enable row level security;
alter table public.attendance_guest_records enable row level security;
revoke all on public.attendance_guest_access from anon, authenticated;
revoke all on public.attendance_guest_records from anon, authenticated;
grant select on public.attendance_guest_records to authenticated;
drop policy if exists attendance_guest_records_read_managers on public.attendance_guest_records;
create policy attendance_guest_records_read_managers on public.attendance_guest_records for select to authenticated
using ((select private.is_admin()) or (select private.is_active_dewan()) or (select private.is_active_pembina()));
create or replace function public.close_guest_qr_when_attendance_closes()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.is_open is true and new.is_open is false then
    update public.attendance_guest_access set is_active = false, closed_at = now()
    where session_id = new.id and is_active is true;
  end if;
  return new;
end;
$$;
drop trigger if exists attendance_session_close_guest_qr on public.attendance_sessions;
create trigger attendance_session_close_guest_qr after update of is_open on public.attendance_sessions
for each row execute function public.close_guest_qr_when_attendance_closes();
revoke all on function public.close_guest_qr_when_attendance_closes() from public, anon, authenticated;
