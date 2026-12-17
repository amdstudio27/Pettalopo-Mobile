-- Require a unit on every guest submission and enable live updates for the unified attendance table.
alter table public.attendance_guest_records
  alter column satuan set not null;

alter publication supabase_realtime
  add table public.attendance_guest_records;
