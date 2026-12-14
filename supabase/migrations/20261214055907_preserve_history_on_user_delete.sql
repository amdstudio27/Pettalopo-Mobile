-- Preserve historical user UUIDs when an account is removed.
-- Member-owned operational rows remain auditable after auth.users deletion.
-- Only the member_profiles -> auth.users cascade remains, removing the active account
-- and its public directory row while retaining historical references in payload tables.

alter table public.attendance_records
  drop constraint if exists attendance_records_user_id_fkey;

alter table public.ambalan_chats
  drop constraint if exists ambalan_chats_sender_id_fkey;

alter table public.kegiatan_evaluations
  drop constraint if exists kegiatan_evaluations_user_id_fkey;

alter table public.attendance_sessions
  drop constraint if exists attendance_sessions_opened_by_fkey;

alter table public.ambalan_config
  drop constraint if exists ambalan_config_updated_by_fkey;

alter table public.ambalan_profile
  drop constraint if exists ambalan_profile_updated_by_fkey;

alter table public.masa_bakti_archives
  drop constraint if exists masa_bakti_archives_archived_by_fkey;

alter table public.member_profiles
  drop constraint if exists member_profiles_approved_by_fkey;
