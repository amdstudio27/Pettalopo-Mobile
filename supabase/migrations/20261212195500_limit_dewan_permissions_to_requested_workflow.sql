-- Keep Dewan permissions limited to the requested workflow.
drop policy if exists "attendance_records_delete_admin_or_dewan" on public.attendance_records;
create policy "attendance_records_delete_admin"
on public.attendance_records for delete to authenticated
using ((select private.is_admin()));

drop policy if exists "active_kegiatan_insert_admin_or_dewan" on public.active_kegiatan;
create policy "active_kegiatan_insert_admin"
on public.active_kegiatan for insert to authenticated
with check ((select private.is_admin()));

drop policy if exists "active_kegiatan_update_admin_or_dewan" on public.active_kegiatan;
create policy "active_kegiatan_update_admin"
on public.active_kegiatan for update to authenticated
using ((select private.is_admin()))
with check ((select private.is_admin()));

drop policy if exists "active_kegiatan_delete_admin_or_dewan" on public.active_kegiatan;
create policy "active_kegiatan_delete_admin"
on public.active_kegiatan for delete to authenticated
using ((select private.is_admin()));
