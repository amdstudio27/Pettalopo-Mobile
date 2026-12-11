-- Tighten write policies to avoid overlapping permissive policies and index FK columns.
drop policy if exists "program_kerja_write_admin" on public.program_kerja;
create policy "program_kerja_insert_admin" on public.program_kerja for insert to authenticated with check ((select private.is_admin()));
create policy "program_kerja_update_admin" on public.program_kerja for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "program_kerja_delete_admin" on public.program_kerja for delete to authenticated using ((select private.is_admin()));

drop policy if exists "attendance_sessions_write_admin" on public.attendance_sessions;
create policy "attendance_sessions_insert_admin" on public.attendance_sessions for insert to authenticated with check ((select private.is_admin()));
create policy "attendance_sessions_update_admin" on public.attendance_sessions for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "attendance_sessions_delete_admin" on public.attendance_sessions for delete to authenticated using ((select private.is_admin()));

drop policy if exists "active_kegiatan_write_admin" on public.active_kegiatan;
create policy "active_kegiatan_insert_admin" on public.active_kegiatan for insert to authenticated with check ((select private.is_admin()));
create policy "active_kegiatan_update_admin" on public.active_kegiatan for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "active_kegiatan_delete_admin" on public.active_kegiatan for delete to authenticated using ((select private.is_admin()));

drop policy if exists "notifications_write_admin" on public.ambalan_notifications;
create policy "notifications_insert_admin" on public.ambalan_notifications for insert to authenticated with check ((select private.is_admin()));
create policy "notifications_update_admin" on public.ambalan_notifications for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "notifications_delete_admin" on public.ambalan_notifications for delete to authenticated using ((select private.is_admin()));

drop policy if exists "config_write_admin" on public.ambalan_config;
create policy "config_insert_admin" on public.ambalan_config for insert to authenticated with check ((select private.is_admin()));
create policy "config_update_admin" on public.ambalan_config for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "config_delete_admin" on public.ambalan_config for delete to authenticated using ((select private.is_admin()));

drop policy if exists "ambalan_profile_write_admin" on public.ambalan_profile;
create policy "ambalan_profile_insert_admin" on public.ambalan_profile for insert to authenticated with check ((select private.is_admin()));
create policy "ambalan_profile_update_admin" on public.ambalan_profile for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "ambalan_profile_delete_admin" on public.ambalan_profile for delete to authenticated using ((select private.is_admin()));

drop policy if exists "materi_write_admin" on public.materi_belajar;
create policy "materi_insert_admin" on public.materi_belajar for insert to authenticated with check ((select private.is_admin()));
create policy "materi_update_admin" on public.materi_belajar for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "materi_delete_admin" on public.materi_belajar for delete to authenticated using ((select private.is_admin()));

create index if not exists member_profiles_approved_by_idx on public.member_profiles(approved_by);
create index if not exists attendance_sessions_opened_by_idx on public.attendance_sessions(opened_by);
create index if not exists ambalan_chats_sender_id_idx on public.ambalan_chats(sender_id);
create index if not exists kegiatan_evaluations_user_id_idx on public.kegiatan_evaluations(user_id);
create index if not exists ambalan_config_updated_by_idx on public.ambalan_config(updated_by);
create index if not exists ambalan_profile_updated_by_idx on public.ambalan_profile(updated_by);
