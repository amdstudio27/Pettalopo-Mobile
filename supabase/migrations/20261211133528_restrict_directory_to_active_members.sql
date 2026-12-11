-- Restrict the public directory to active members only; admins can still review all rows.
create or replace function private.is_active_profile(target_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.member_profiles viewer
    join auth.users viewer_auth on viewer_auth.id = viewer.id
    join public.member_profiles target on target.id = target_user_id
    where viewer.id = (select auth.uid())
      and viewer.member_status = 'active'
      and viewer_auth.email_confirmed_at is not null
      and target.member_status = 'active'
  );
$$;

revoke all on function private.is_active_profile(uuid) from public, anon;
grant execute on function private.is_active_profile(uuid) to authenticated;

drop policy if exists "public_members_read_active" on public.public_members;
create policy "public_members_read_active_profiles" on public.public_members
for select to authenticated
using ((select private.is_admin()) or (select private.is_active_profile(uid)));
