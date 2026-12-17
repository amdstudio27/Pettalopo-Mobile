-- Enable live updates for the unified member and guest attendance table.
alter publication supabase_realtime
  add table public.attendance_guest_records;
