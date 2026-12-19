create or replace function private.handle_member_role_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_title text;
  v_desc text;
  v_id text;
  v_now_ms bigint;
begin
  if old.role is not distinct from new.role then
    return new;
  end if;

  -- Promotion to Admin (including Admin 2) is not the end of Dewan service.
  -- set_admin_two synchronizes public_members explicitly after this trigger returns.
  if new.role = 'admin' then
    return new;
  end if;

  if new.role = 'dewan' and old.role <> 'dewan' then
    v_title := 'Selamat, Anda menjadi Dewan Ambalan';
    v_desc := 'Selamat, Anda sekarang adalah Dewan Ambalan. Anda dapat mengakses Ruang Kerja Dewan Ambalan melalui aplikasi Pettalopo.';
  elsif old.role = 'dewan' and new.role <> 'dewan' then
    v_title := 'Masa Tugas Dewan Ambalan Berakhir';
    v_desc := 'Terima kasih atas dedikasinya selama menjadi Dewan Ambalan. Sekarang Anda bukan lagi Dewan, sehingga fitur Ruang Kerja Dewan Ambalan tidak dapat lagi diakses.';
  else
    return new;
  end if;

  update public.public_members pm
    set role = case when new.role = 'dewan' then 'dewan' else 'anggota' end,
        is_dewan = (new.role = 'dewan'),
        dewan_jabatan = case
          when new.role = 'dewan' then coalesce(
            (select nullif(btrim(p.profile_data ->> 'dewanJabatan'), '') from public.member_profiles p where p.id = new.id),
            pm.dewan_jabatan,
            ''
          )
          else ''
        end
    where pm.uid = new.id;

  v_id := 'status-' || gen_random_uuid()::text;
  v_now_ms := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
  insert into public.ambalan_notifications(id, recipient_id, read_at, payload, created_at_number)
  values (
    v_id,
    new.id,
    null,
    jsonb_build_object(
      'id', v_id,
      'title', v_title,
      'desc', v_desc,
      'time', 'Baru saja',
      'unread', true,
      'type', 'general',
      'createdAtNumber', v_now_ms
    ),
    v_now_ms
  );

  return new;
end;
$$;
