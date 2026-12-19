drop policy if exists notifications_delete_admin on public.ambalan_notifications;
create policy notifications_delete_recipient_only
  on public.ambalan_notifications for delete to authenticated
  using (recipient_id = (select auth.uid()));
