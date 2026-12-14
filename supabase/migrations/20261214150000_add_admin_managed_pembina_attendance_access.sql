-- Add an admin-managed Pembina role and allow active Pembina to read attendance lists.
alter table public.member_profiles
  drop constraint if exists member_profiles_role_check;
alter table public.member_profiles
  add constraint member_profiles_role_check
  check (role = any (array['member'::text, 'dewan'::text, 'admin'::text, 'pembina'::text]));

create or replace function private.is_active_pembina()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1 from public.member_profiles p
    where p.id = (select auth.uid())
      and p.role = 'pembina'
      and p.member_status = 'active'
  ) and exists (
    select 1 from auth.users u
    where u.id = (select auth.uid())
      and u.email_confirmed_at is not null
  );
$function$;

create or replace function private.prevent_unmanaged_member_role_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if tg_op = 'INSERT' then
    if new.role <> 'member' and not private.is_admin() then
      raise exception 'Only an active Admin can assign privileged roles.';
    end if;
  elsif new.role is distinct from old.role and not private.is_admin() then
    raise exception 'Only an active Admin can change account roles.';
  end if;
  return new;
end;
$function$;

revoke all on function private.prevent_unmanaged_member_role_change() from public, anon, authenticated;
drop trigger if exists prevent_unmanaged_member_role_change on public.member_profiles;
create trigger prevent_unmanaged_member_role_change
before insert or update of role on public.member_profiles
for each row execute function private.prevent_unmanaged_member_role_change();

drop policy if exists attendance_records_read_owner_admin_dewan on public.attendance_records;
create policy attendance_records_read_owner_admin_dewan_pembina
on public.attendance_records
for select
to authenticated
using (
  user_id = (select auth.uid())
  or (select private.is_admin())
  or (select private.is_active_dewan())
  or (select private.is_active_pembina())
);
