-- Remove exact submission times from secret evaluation payloads and round the
-- ordering timestamp to the calendar day to reduce re-identification risk.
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
      - 'tingkat'
      - 'submittedAt'
      - 'timestamp';
    if new.evaluation_timestamp is not null then
      new.evaluation_timestamp := (new.evaluation_timestamp / 86400000) * 86400000;
    end if;
  end if;
  return new;
end;
$function$;
