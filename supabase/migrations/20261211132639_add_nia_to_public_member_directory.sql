alter table public.public_members add column if not exists nia text;

create or replace function private.protect_public_member_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) = old.uid and not private.is_admin() then
    if new.role is distinct from old.role
      or new.is_dewan is distinct from old.is_dewan
      or new.dewan_jabatan is distinct from old.dewan_jabatan
      or new.nia is distinct from old.nia then
      raise exception 'Role, NIA, and Dewan assignment can only be changed by Admin Utama';
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
