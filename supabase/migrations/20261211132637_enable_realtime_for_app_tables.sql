-- Enable Supabase Realtime for the app's existing live data subscriptions.
do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'member_profiles',
    'public_members',
    'program_kerja',
    'attendance_sessions',
    'attendance_records',
    'ambalan_chats',
    'active_kegiatan',
    'kegiatan_evaluations',
    'ambalan_notifications',
    'ambalan_config',
    'ambalan_profile'
  ] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = table_name
    ) then
      execute format('alter publication supabase_realtime add table public.%I', table_name);
    end if;
  end loop;
end
$$;
