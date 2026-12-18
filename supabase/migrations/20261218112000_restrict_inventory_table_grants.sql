revoke all on table public.ambalan_inventory_categories from public, anon;
revoke all on table public.ambalan_inventory_items from public, anon;
grant select, insert, update, delete on public.ambalan_inventory_categories to authenticated;
grant select, insert, update, delete on public.ambalan_inventory_items to authenticated;