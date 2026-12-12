-- Allow authenticated, active Dewan members to create and update program kerja.
-- Deletion remains restricted to active admins.
create or replace function private.is_active_dewan()
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select exists (
    select 1 from public.member_profiles p
    where p.id = (select auth.uid())
      and p.role = 'dewan'
      and p.member_status = 'active'
  ) and exists (
    select 1 from auth.users u
    where u.id = (select auth.uid())
      and u.email_confirmed_at is not null
  );
$function$;

revoke all on function private.is_active_dewan() from public;
grant execute on function private.is_active_dewan() to authenticated;

drop policy if exists "program_kerja_insert_admin" on public.program_kerja;
create policy "program_kerja_insert_admin_or_dewan"
on public.program_kerja for insert to authenticated
with check ((select private.is_admin()) or (select private.is_active_dewan()));

drop policy if exists "program_kerja_update_admin" on public.program_kerja;
create policy "program_kerja_update_admin_or_dewan"
on public.program_kerja for update to authenticated
using ((select private.is_admin()) or (select private.is_active_dewan()))
with check ((select private.is_admin()) or (select private.is_active_dewan()));
