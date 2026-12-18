create table public.ambalan_inventory_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(btrim(name)) between 1 and 80),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create table public.ambalan_inventory_items (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.ambalan_inventory_categories(id) on delete restrict,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  quantity integer not null default 1 check (quantity >= 0),
  condition text not null default 'Baik' check (condition in ('Baik', 'Rusak Ringan', 'Rusak Berat')),
  notes text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.ambalan_inventory_categories enable row level security;
alter table public.ambalan_inventory_items enable row level security;
grant select, insert, update, delete on public.ambalan_inventory_categories to authenticated;
grant select, insert, update, delete on public.ambalan_inventory_items to authenticated;
create policy inventory_categories_read_managers on public.ambalan_inventory_categories for select to authenticated using ((select private.is_admin()) or (select private.is_active_dewan()));
create policy inventory_categories_insert_managers on public.ambalan_inventory_categories for insert to authenticated with check ((select private.is_admin()) or (select private.is_active_dewan()));
create policy inventory_categories_update_managers on public.ambalan_inventory_categories for update to authenticated using ((select private.is_admin()) or (select private.is_active_dewan())) with check ((select private.is_admin()) or (select private.is_active_dewan()));
create policy inventory_categories_delete_managers on public.ambalan_inventory_categories for delete to authenticated using ((select private.is_admin()) or (select private.is_active_dewan()));
create policy inventory_items_read_managers on public.ambalan_inventory_items for select to authenticated using ((select private.is_admin()) or (select private.is_active_dewan()));
create policy inventory_items_insert_managers on public.ambalan_inventory_items for insert to authenticated with check ((select private.is_admin()) or (select private.is_active_dewan()));
create policy inventory_items_update_managers on public.ambalan_inventory_items for update to authenticated using ((select private.is_admin()) or (select private.is_active_dewan())) with check ((select private.is_admin()) or (select private.is_active_dewan()));
create policy inventory_items_delete_managers on public.ambalan_inventory_items for delete to authenticated using ((select private.is_admin()) or (select private.is_active_dewan()));
insert into public.ambalan_inventory_categories (name) values
('Perlengkapan Perkemahan'), ('Perlengkapan Upacara'), ('Perlengkapan Administrasi'), ('Seragam dan Atribut'), ('Peralatan Lainnya')
on conflict (name) do nothing;