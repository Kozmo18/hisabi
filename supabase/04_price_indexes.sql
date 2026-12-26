-- Run after 03_frontend_alignment.sql
-- Food Price Index and Transport Index: items, monthly prices, default basket.

create table public.price_items (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  index_type text not null check (index_type in ('food', 'transport')),
  name       text not null check (length(trim(name)) > 0),
  unit       text not null check (length(trim(unit)) > 0),
  weight     numeric(6,2) not null default 1 check (weight > 0),
  sort_order int not null default 0,
  is_active  boolean not null default true,
  created_at timestamptz not null default now(),
  unique (user_id, id),
  unique (user_id, index_type, name)
);

create table public.price_entries (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  item_id    uuid not null,
  month      date not null check (extract(day from month) = 1),
  price      numeric(14,2) not null check (price > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (user_id, item_id) references public.price_items (user_id, id) on delete cascade,
  unique (item_id, month)
);
create index on public.price_entries (user_id, month desc);
create trigger price_entries_touch before update on public.price_entries
  for each row execute function private.touch_updated_at();

alter table public.price_items   enable row level security;
alter table public.price_entries enable row level security;
create policy price_items_own on public.price_items for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy price_entries_own on public.price_entries for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.price_items, public.price_entries from anon;
grant select, insert, update, delete on public.price_items, public.price_entries to authenticated;

create function private.seed_price_items(p_user uuid)
returns void language sql security definer set search_path = '' as $$
  insert into public.price_items (user_id, index_type, name, unit, weight, sort_order)
  select p_user, v.t, v.n, v.u, v.w, v.s
  from (values
    ('food', 'Sorghum (dura)', 'kg', 14, 1), ('food', 'Wheat flour', 'kg', 10, 2),
    ('food', 'Bread', 'piece', 8, 3), ('food', 'Rice', 'kg', 6, 4), ('food', 'Sugar', 'kg', 8, 5),
    ('food', 'Cooking oil', 'litre', 9, 6), ('food', 'Lentils', 'kg', 5, 7),
    ('food', 'Beans (foul)', 'kg', 5, 8), ('food', 'Milk', 'litre', 6, 9),
    ('food', 'Beef', 'kg', 9, 10), ('food', 'Chicken', 'kg', 7, 11), ('food', 'Eggs', 'piece', 4, 12),
    ('food', 'Tomatoes', 'kg', 4, 13), ('food', 'Onions', 'kg', 5, 14),
    ('transport', 'Petrol (gasoline)', 'litre', 30, 1), ('transport', 'Diesel (gasoil)', 'litre', 20, 2),
    ('transport', 'Bus / minibus fare', 'ride', 25, 3), ('transport', 'Rickshaw fare', 'ride', 15, 4),
    ('transport', 'Taxi fare', 'ride', 10, 5)
  ) as v(t, n, u, w, s)
  on conflict do nothing;
$$;
revoke all on function private.seed_price_items(uuid) from public;

create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, new.raw_user_meta_data ->> 'display_name');

  insert into public.categories (user_id, name, kind, is_default)
  select new.id, c, 'expense', true
    from unnest(array['Food','Transportation','Shopping','Bills','Family Support','Healthcare',
                      'Education','Entertainment','Personal Care','Other']) as c
  union all
  select new.id, c, 'income', true
    from unnest(array['Salary','Additional Income','Gifts','Business Income','Refunds','Other Income']) as c;

  insert into public.accounts (user_id, name, type) values (new.id, 'Cash', 'cash');
  perform private.seed_price_items(new.id);
  return new;
end $$;

-- Existing users: add the default items
select private.seed_price_items(id) from auth.users;
