-- =====================================================================
-- Run after 01_schema.sql and 02_multicurrency.sql
-- Table access for signed-in users + columns the frontend needs
-- =====================================================================

grant usage on schema public to authenticated;
grant select on public.profiles to authenticated;
grant select, delete on public.accounts to authenticated;
grant select, insert, update, delete on public.categories, public.expenses,
      public.incomes, public.transfers to authenticated;
grant select on public.monthly_summaries to authenticated;
grant select on public.account_balance_audit to authenticated;

alter table public.categories add column kind text not null default 'expense' check (kind in ('income','expense'));
alter table public.categories drop constraint if exists categories_user_id_name_key;
alter table public.categories add constraint categories_user_kind_name_key unique (user_id, kind, name);

alter table public.incomes add column category_id uuid;
alter table public.incomes add foreign key (user_id, category_id)
  references public.categories (user_id, id) on delete set null (category_id);
create index on public.incomes (category_id);

alter table public.expenses add column rate numeric check (rate > 0);
alter table public.incomes  add column rate numeric check (rate > 0);

create table public.exchange_rates (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  effective_date date not null default current_date,
  usd_sdg        numeric(14,4) not null check (usd_sdg > 0),
  created_at     timestamptz not null default now()
);
create index on public.exchange_rates (user_id, effective_date desc);
alter table public.exchange_rates enable row level security;
create policy exchange_rates_own on public.exchange_rates for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.exchange_rates from anon;
grant select, insert, delete on public.exchange_rates to authenticated;

grant insert (id, name, type, currency, opening_balance) on public.accounts to authenticated;
grant update (currency) on public.accounts to authenticated;

create function private.accounts_currency_lock()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.currency is distinct from old.currency and (
       exists (select 1 from public.expenses  where account_id = old.id)
    or exists (select 1 from public.incomes   where account_id = old.id)
    or exists (select 1 from public.transfers where from_account_id = old.id or to_account_id = old.id)) then
    raise exception 'Cannot change the currency of an account that has transactions';
  end if;
  return new;
end $$;
create trigger accounts_currency_lock_trg
  before update on public.accounts
  for each row execute function private.accounts_currency_lock();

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
  return new;
end $$;
