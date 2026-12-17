-- Unify member and guest attendance under the same Putra/Putri lists.
alter table public.attendance_guest_records
  add column if not exists satuan text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.attendance_guest_records'::regclass
      and conname = 'attendance_guest_records_satuan_check'
  ) then
    alter table public.attendance_guest_records
      add constraint attendance_guest_records_satuan_check
      check (satuan in ('Putra', 'Putri')) not valid;
  end if;
end;
$$;

alter table public.attendance_guest_records
  validate constraint attendance_guest_records_satuan_check;

-- Expose only the identity fields needed for attendance reports to authorized managers.
-- Ordinary members cannot retrieve other members' phone numbers through this function.
create or replace function public.get_attendance_member_details(p_user_ids uuid[])
returns table (
  user_id uuid,
  full_name text,
  jabatan text,
  nomor_hp text,
  satuan text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    profile.id,
    coalesce(
      nullif(btrim(profile.profile_data ->> 'nama'), ''),
      nullif(btrim(profile.full_name), ''),
      'Anggota Ambalan'
    ),
    coalesce(
      nullif(btrim(profile.profile_data ->> 'dewanJabatan'), ''),
      nullif(btrim(profile.profile_data ->> 'jabatan'), ''),
      '-'
    ),
    coalesce(
      nullif(btrim(profile.profile_data ->> 'nomorWA'), ''),
      nullif(btrim(profile.profile_data ->> 'nomorWhatsApp'), ''),
      '-'
    ),
    case lower(coalesce(
      nullif(btrim(profile.profile_data ->> 'satuan'), ''),
      nullif(btrim(profile.profile_data ->> 'gender'), '')
    ))
      when 'putra' then 'Putra'
      when 'putri' then 'Putri'
      else null
    end
  from public.member_profiles as profile
  where profile.id = any(coalesce(p_user_ids, array[]::uuid[]))
    and (select auth.uid()) is not null
    and (
      (select private.is_admin())
      or (select private.is_active_dewan())
      or (select private.is_active_pembina())
    );
$$;

revoke all on function public.get_attendance_member_details(uuid[]) from public, anon, authenticated;
grant execute on function public.get_attendance_member_details(uuid[]) to authenticated;
