alter table public.attendance_session_codes
  add column if not exists code_ciphertext text;
