-- Return only the member rank fields needed to order attendance reports.
-- Access is limited to active administrators, Dewan, and Pembina.
create or replace function public.get_attendance_member_sort_details(p_user_ids uuid[])
returns table (
  user_id uuid,
  role text,
  member_type text,
  dewan_jabatan text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    profile.id,
    profile.role,
    profile.member_type,
    coalesce(
      nullif(btrim(profile.profile_data ->> 'dewanJabatan'), ''),
      nullif(btrim(profile.profile_data ->> 'jabatan'), ''),
      ''
    )
  from public.member_profiles as profile
  where profile.id = any(coalesce(p_user_ids, array[]::uuid[]))
    and (select auth.uid()) is not null
    and (
      (select private.is_admin())
      or (select private.is_active_dewan())
      or (select private.is_active_pembina())
    );
$$;

revoke all on function public.get_attendance_member_sort_details(uuid[]) from public, anon, authenticated;
grant execute on function public.get_attendance_member_sort_details(uuid[]) to authenticated;
