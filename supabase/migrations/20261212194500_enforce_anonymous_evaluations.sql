-- Enforce anonymity in the database, even if a modified client submits identity fields.
create or replace function private.strip_secret_evaluation_identity()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
  if coalesce(new.payload ->> 'sifatEvaluasi', '') = 'rahasia' then
    new.payload := new.payload
      - 'memberName'
      - 'memberUid'
      - 'satuan'
      - 'sangga'
      - 'tingkat';
  end if;
  return new;
end;
$function$;

revoke all on function private.strip_secret_evaluation_identity() from public;
drop trigger if exists kegiatan_evaluations_strip_secret_identity on public.kegiatan_evaluations;
create trigger kegiatan_evaluations_strip_secret_identity
before insert or update of payload on public.kegiatan_evaluations
for each row execute function private.strip_secret_evaluation_identity();
