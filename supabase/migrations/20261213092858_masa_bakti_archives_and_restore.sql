-- Archive and restore operational data per Dewan Ambalan term.
-- The snapshot is immutable; live activity tables are only cleared after a successful archive.
create table public.masa_bakti_archives (
  id uuid primary key default gen_random_uuid(),
  period_name text not null,
  archived_at timestamptz not null default now(),
  archived_by uuid not null references auth.users(id),
  snapshot jsonb not null
);

alter table public.masa_bakti_archives enable row level security;
revoke all on public.masa_bakti_archives from anon, authenticated;
create policy "masa_bakti_archives_read_dewan"
on public.masa_bakti_archives for select to authenticated
using ((select private.is_admin()) or (select private.is_active_dewan()));

create or replace function private.snapshot_current_masa_bakti(p_local_data jsonb)
returns jsonb
language sql
set search_path = ''
as $function$
  select jsonb_build_object(
    'program_kerja', coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from public.program_kerja t), '[]'::jsonb),
    'attendance_sessions', coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from public.attendance_sessions t), '[]'::jsonb),
    'attendance_records', coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from public.attendance_records t), '[]'::jsonb),
    'kegiatan_evaluations', coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from public.kegiatan_evaluations t), '[]'::jsonb),
    'active_kegiatan', coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from public.active_kegiatan t), '[]'::jsonb),
    'ambalan_notifications', coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from public.ambalan_notifications t), '[]'::jsonb),
    'local_data', coalesce(p_local_data, '{}'::jsonb)
  );
$function$;
revoke all on function private.snapshot_current_masa_bakti(jsonb) from public, anon, authenticated;

create or replace function public.archive_current_masa_bakti(
  p_period_name text,
  p_local_data jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_archive_id uuid;
  v_snapshot jsonb;
begin
  if auth.uid() is null or not (private.is_admin() or private.is_active_dewan()) then
    raise exception 'Hanya Admin atau Dewan Ambalan aktif yang dapat mengakhiri masa bakti.';
  end if;
  if nullif(btrim(p_period_name), '') is null then
    raise exception 'Nama masa bakti wajib diisi.';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('pettalopo-masa-bakti'));
  v_snapshot := private.snapshot_current_masa_bakti(p_local_data);

  insert into public.masa_bakti_archives(period_name, archived_by, snapshot)
  values (btrim(p_period_name), auth.uid(), v_snapshot)
  returning id into v_archive_id;

  delete from public.attendance_records;
  delete from public.attendance_sessions;
  delete from public.program_kerja;
  delete from public.kegiatan_evaluations;
  delete from public.active_kegiatan;
  delete from public.ambalan_notifications;

  return v_archive_id;
end;
$function$;
revoke all on function public.archive_current_masa_bakti(text, jsonb) from public, anon;
grant execute on function public.archive_current_masa_bakti(text, jsonb) to authenticated;

create or replace function public.list_masa_bakti_archives()
returns table(archive_id uuid, period_name text, archived_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  if auth.uid() is null or not (private.is_admin() or private.is_active_dewan()) then
    raise exception 'Hanya Admin atau Dewan Ambalan aktif yang dapat melihat riwayat masa bakti.';
  end if;
  return query
    select a.id, a.period_name, a.archived_at
    from public.masa_bakti_archives a
    order by a.archived_at desc;
end;
$function$;
revoke all on function public.list_masa_bakti_archives() from public, anon;
grant execute on function public.list_masa_bakti_archives() to authenticated;

create or replace function public.restore_masa_bakti(
  p_archive_id uuid,
  p_local_data jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_snapshot jsonb;
  v_target_name text;
  v_backup_name text;
begin
  if auth.uid() is null or not (private.is_admin() or private.is_active_dewan()) then
    raise exception 'Hanya Admin atau Dewan Ambalan aktif yang dapat memuat masa bakti.';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('pettalopo-masa-bakti'));
  select a.snapshot, a.period_name
    into v_snapshot, v_target_name
    from public.masa_bakti_archives a
    where a.id = p_archive_id;
  if v_snapshot is null then
    raise exception 'Arsip masa bakti tidak ditemukan.';
  end if;

  if exists (select 1 from public.program_kerja)
    or exists (select 1 from public.attendance_sessions)
    or exists (select 1 from public.attendance_records)
    or exists (select 1 from public.kegiatan_evaluations)
    or exists (select 1 from public.active_kegiatan)
    or exists (select 1 from public.ambalan_notifications)
    or coalesce(p_local_data, '{}'::jsonb) <> '{}'::jsonb then
    v_backup_name := 'Cadangan otomatis sebelum memuat ' || v_target_name;
    insert into public.masa_bakti_archives(period_name, archived_by, snapshot)
    values (v_backup_name, auth.uid(), private.snapshot_current_masa_bakti(p_local_data));
  end if;

  delete from public.attendance_records;
  delete from public.attendance_sessions;
  delete from public.program_kerja;
  delete from public.kegiatan_evaluations;
  delete from public.active_kegiatan;
  delete from public.ambalan_notifications;

  insert into public.program_kerja(id, payload, updated_at)
  select r.id, r.payload, coalesce(r.updated_at, now())
  from jsonb_to_recordset(coalesce(v_snapshot->'program_kerja', '[]'::jsonb))
    as r(id text, payload jsonb, updated_at timestamptz);

  insert into public.attendance_sessions(id, payload, is_open, opened_by, updated_at)
  select r.id, r.payload, coalesce(r.is_open, false), r.opened_by, coalesce(r.updated_at, now())
  from jsonb_to_recordset(coalesce(v_snapshot->'attendance_sessions', '[]'::jsonb))
    as r(id text, payload jsonb, is_open boolean, opened_by uuid, updated_at timestamptz);

  insert into public.attendance_records(id, session_id, user_id, payload, created_at)
  select r.id, r.session_id, r.user_id, r.payload, coalesce(r.created_at, now())
  from jsonb_to_recordset(coalesce(v_snapshot->'attendance_records', '[]'::jsonb))
    as r(id text, session_id text, user_id uuid, payload jsonb, created_at timestamptz);

  insert into public.kegiatan_evaluations(id, user_id, payload, evaluation_timestamp)
  select r.id, r.user_id, r.payload, coalesce(r.evaluation_timestamp, 0)
  from jsonb_to_recordset(coalesce(v_snapshot->'kegiatan_evaluations', '[]'::jsonb))
    as r(id text, user_id uuid, payload jsonb, evaluation_timestamp bigint);

  insert into public.active_kegiatan(id, payload, updated_at)
  select r.id, r.payload, coalesce(r.updated_at, now())
  from jsonb_to_recordset(coalesce(v_snapshot->'active_kegiatan', '[]'::jsonb))
    as r(id text, payload jsonb, updated_at timestamptz);

  insert into public.ambalan_notifications(id, payload, created_at_number)
  select r.id, r.payload, coalesce(r.created_at_number, 0)
  from jsonb_to_recordset(coalesce(v_snapshot->'ambalan_notifications', '[]'::jsonb))
    as r(id text, payload jsonb, created_at_number bigint);

  return jsonb_build_object(
    'period_name', v_target_name,
    'local_data', coalesce(v_snapshot->'local_data', '{}'::jsonb),
    'program_kerja', coalesce(v_snapshot->'program_kerja', '[]'::jsonb)
  );
end;
$function$;
revoke all on function public.restore_masa_bakti(uuid, jsonb) from public, anon;
grant execute on function public.restore_masa_bakti(uuid, jsonb) to authenticated;
