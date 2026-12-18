-- Store attendance codes outside member-readable session payloads.
create table if not exists public.attendance_session_codes (
  session_id text primary key references public.attendance_sessions(id) on delete cascade,
  code_hash text not null,
  created_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.attendance_session_codes enable row level security;
revoke all on table public.attendance_session_codes from anon, authenticated;
grant all on table public.attendance_session_codes to service_role;

-- Member attendance must be written by the server after code verification.
drop policy if exists attendance_records_insert_owner on public.attendance_records;
create policy attendance_records_insert_managers
  on public.attendance_records
  for insert
  to authenticated
  with check (
    (select private.is_admin())
    or (select private.is_active_dewan())
    or (select private.is_active_pembina())
  );
