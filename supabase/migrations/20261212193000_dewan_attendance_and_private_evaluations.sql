-- Give active Dewan the requested activity and attendance management access.
-- Secret evaluation identity remains protected at both payload and SQL-column levels.

drop policy if exists "attendance_sessions_insert_admin" on public.attendance_sessions;
create policy "attendance_sessions_insert_admin_or_dewan"
on public.attendance_sessions for insert to authenticated
with check ((select private.is_admin()) or (select private.is_active_dewan()));

drop policy if exists "attendance_sessions_update_admin" on public.attendance_sessions;
create policy "attendance_sessions_update_admin_or_dewan"
on public.attendance_sessions for update to authenticated
using ((select private.is_admin()) or (select private.is_active_dewan()))
with check ((select private.is_admin()) or (select private.is_active_dewan()));

drop policy if exists "attendance_sessions_delete_admin" on public.attendance_sessions;
create policy "attendance_sessions_delete_admin_or_dewan"
on public.attendance_sessions for delete to authenticated
using ((select private.is_admin()) or (select private.is_active_dewan()));

drop policy if exists "attendance_records_read_owner_admin" on public.attendance_records;
create policy "attendance_records_read_owner_admin_dewan"
on public.attendance_records for select to authenticated
using (
  user_id = (select auth.uid())
  or (select private.is_admin())
  or (select private.is_active_dewan())
);

drop policy if exists "attendance_records_delete_admin" on public.attendance_records;
create policy "attendance_records_delete_admin_or_dewan"
on public.attendance_records for delete to authenticated
using ((select private.is_admin()) or (select private.is_active_dewan()));

drop policy if exists "evaluations_read_owner_admin" on public.kegiatan_evaluations;
create policy "evaluations_read_owner_admin_dewan"
on public.kegiatan_evaluations for select to authenticated
using (
  user_id = (select auth.uid())
  or (select private.is_admin())
  or (select private.is_active_dewan())
);

-- The row owner column is used internally by RLS, but is not readable through
-- PostgREST. The visible name for ordinary evaluations lives in payload;
-- anonymous payloads contain neither memberName nor memberUid.
revoke select on table public.kegiatan_evaluations from anon, authenticated;
grant select (id, payload, evaluation_timestamp)
on table public.kegiatan_evaluations to authenticated;

drop policy if exists "active_kegiatan_insert_admin" on public.active_kegiatan;
create policy "active_kegiatan_insert_admin_or_dewan"
on public.active_kegiatan for insert to authenticated
with check ((select private.is_admin()) or (select private.is_active_dewan()));

drop policy if exists "active_kegiatan_update_admin" on public.active_kegiatan;
create policy "active_kegiatan_update_admin_or_dewan"
on public.active_kegiatan for update to authenticated
using ((select private.is_admin()) or (select private.is_active_dewan()))
with check ((select private.is_admin()) or (select private.is_active_dewan()));

drop policy if exists "active_kegiatan_delete_admin" on public.active_kegiatan;
create policy "active_kegiatan_delete_admin_or_dewan"
on public.active_kegiatan for delete to authenticated
using ((select private.is_admin()) or (select private.is_active_dewan()));

drop policy if exists "program_kerja_delete_admin" on public.program_kerja;
create policy "program_kerja_delete_admin_or_dewan"
on public.program_kerja for delete to authenticated
using ((select private.is_admin()) or (select private.is_active_dewan()));
