-- Membership type is derived from birth date and cannot be self-promoted to access another chat group.
create or replace function private.bootstrap_member_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  is_primary_admin boolean;
  profile_name text;
  profile_type text := 'anggota_ambalan';
  profile_payload jsonb;
  member_gudep text;
  member_satuan text;
  member_sangga text;
  member_tingkat text;
begin
  is_primary_admin := lower(coalesce(new.email, '')) = 'amirmadda10@gmail.com';
  profile_name := coalesce(
    nullif(new.raw_user_meta_data ->> 'full_name', ''),
    nullif(new.raw_user_meta_data ->> 'name', ''),
    split_part(coalesce(new.email, ''), '@', 1)
  );
  if coalesce(new.raw_user_meta_data ->> 'tanggalLahir', '') ~ '^\d{4}-\d{2}-\d{2}$' then
    begin
      if (new.raw_user_meta_data ->> 'tanggalLahir')::date <= current_date - interval '21 years' then
        profile_type := 'purna_ambalan';
      end if;
    exception when others then
      profile_type := 'anggota_ambalan';
    end;
  end if;
  member_gudep := case when new.raw_user_meta_data ->> 'gudep' = '10-036' then '10-036' else '10-035' end;
  member_satuan := case when new.raw_user_meta_data ->> 'satuan' = 'Putri' then 'Putri' else 'Putra' end;
  member_sangga := case when new.raw_user_meta_data ->> 'sangga' in ('Perintis','Penegas','Pendobrak','Pencoba','Pelaksana')
    then new.raw_user_meta_data ->> 'sangga' else 'Perintis' end;
  member_tingkat := coalesce(nullif(new.raw_user_meta_data ->> 'tingkat',''), 'Calon Bantara');
  profile_payload := jsonb_strip_nulls(jsonb_build_object(
    'nomorWhatsApp', nullif(new.raw_user_meta_data ->> 'nomorWhatsApp',''),
    'tempatLahir', nullif(new.raw_user_meta_data ->> 'tempatLahir',''),
    'tanggalLahir', nullif(new.raw_user_meta_data ->> 'tanggalLahir',''),
    'ttl', nullif(new.raw_user_meta_data ->> 'ttl',''),
    'gender', nullif(new.raw_user_meta_data ->> 'gender',''),
    'alamat', nullif(new.raw_user_meta_data ->> 'alamat',''),
    'gudep', member_gudep,
    'satuan', member_satuan,
    'sangga', member_sangga,
    'tingkat', member_tingkat,
    'motto', nullif(new.raw_user_meta_data ->> 'motto','')
  ));

  insert into public.member_profiles (
    id, email, full_name, member_status, role, member_type, profile_data
  ) values (
    new.id, coalesce(new.email, ''), profile_name,
    case when is_primary_admin then 'active' else 'pending' end,
    case when is_primary_admin then 'admin' else 'member' end,
    profile_type, profile_payload
  )
  on conflict (id) do nothing;

  insert into public.public_members (uid, nama, nama_lengkap, gudep, satuan, tingkat, sangga, role)
  values (
    new.id, profile_name, profile_name, member_gudep, member_satuan, member_tingkat,
    member_sangga, case when is_primary_admin then 'admin' else 'anggota' end
  )
  on conflict (uid) do nothing;

  return new;
end;
$$;

create or replace function private.protect_member_profile_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) = old.id and not private.is_admin() then
    if new.role is distinct from old.role
      or new.member_status is distinct from old.member_status
      or new.member_type is distinct from old.member_type
      or new.nia is distinct from old.nia
      or new.approved_at is distinct from old.approved_at
      or new.approved_by is distinct from old.approved_by
      or new.email is distinct from old.email then
      raise exception 'Protected member identity and approval fields can only be changed by Admin Utama';
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
