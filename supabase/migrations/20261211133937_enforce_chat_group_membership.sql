-- Enforce group membership in the database, not only in the chat UI.
create or replace function private.can_access_chat_group(target_group text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.member_profiles p
    join auth.users u on u.id = p.id
    where p.id = (select auth.uid())
      and p.member_status = 'active'
      and u.email_confirmed_at is not null
      and (
        p.role = 'admin'
        or (target_group = 'dewan_ambalan' and p.role = 'dewan')
        or (target_group = 'ambalan_aktif' and (p.member_type = 'anggota_ambalan' or p.role = 'dewan'))
        or (target_group = 'purna_ambalan' and p.member_type = 'purna_ambalan')
      )
  );
$$;

revoke all on function private.can_access_chat_group(text) from public, anon;
grant execute on function private.can_access_chat_group(text) to authenticated;

drop policy if exists "chats_read_active" on public.ambalan_chats;
create policy "chats_read_permitted_group" on public.ambalan_chats
for select to authenticated
using ((select private.is_admin()) or (select private.can_access_chat_group(payload ->> 'groupId')));

drop policy if exists "chats_insert_self" on public.ambalan_chats;
create policy "chats_insert_own_permitted_group" on public.ambalan_chats
for insert to authenticated
with check (
  sender_id = (select auth.uid())
  and (select private.can_access_chat_group(payload ->> 'groupId'))
);

drop policy if exists "chats_update_sender_or_admin" on public.ambalan_chats;
create policy "chats_update_own_permitted_group_or_admin" on public.ambalan_chats
for update to authenticated
using (
  (select private.is_admin())
  or (sender_id = (select auth.uid()) and (select private.can_access_chat_group(payload ->> 'groupId')))
)
with check (
  (select private.is_admin())
  or (sender_id = (select auth.uid()) and (select private.can_access_chat_group(payload ->> 'groupId')))
);
