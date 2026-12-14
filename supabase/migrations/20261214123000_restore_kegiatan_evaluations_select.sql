-- Restore the table-level SELECT privilege required by the existing
-- owner/Admin/Dewan RLS policy. RLS remains enabled and unchanged.
grant select on table public.kegiatan_evaluations to authenticated;
