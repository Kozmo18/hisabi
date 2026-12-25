-- =====================================================================
-- Personal Expense Tracker (Hisabi) - Supabase migration
-- Run in the SQL Editor or save as supabase/migrations/<ts>_init.sql
-- =====================================================================

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------
create type public.account_type as enum
  ('cash', 'bank', 'savings', 'wallet', 'credit_card', 'other');

-- ---------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  created_at   timestamptz not null default now()
);

create table public.accounts (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name            text not null check (length(trim(name)) > 0),
  type            public.account_type not null default 'cash',
  currency        char(3) not null default 'SDG',
  opening_balance numeric(14,2) not null default 0,
  current_balance numeric(14,2) not null default 0,   -- maintained by triggers only
  is_archived     boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (user_id, name),
  unique (user_id, id)                                -- target for composite FKs
);

create table public.categories (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (length(trim(name)) > 0),
  icon       text,
  color      text,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, name),
  unique (user_id, id)
);

create table public.expenses (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  account_id   uuid not null,
  category_id  uuid,
  amount       numeric(14,2) not null check (amount > 0),
  expense_date date not null default current_date,
  description  text not null check (length(trim(description)) > 0),
  receipt_path text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  -- composite FKs guarantee the account/category belong to the same user
  foreign key (user_id, account_id)  references public.accounts (user_id, id),
  foreign key (user_id, category_id) references public.categories (user_id, id)
    on delete set null (category_id),
  check (receipt_path is null or receipt_path like user_id::text || '/%')
);

create table public.incomes (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  account_id   uuid not null,
  amount       numeric(14,2) not null check (amount > 0),
  income_date  date not null default current_date,
  source       text not null check (length(trim(source)) > 0),
  notes        text,
  receipt_path text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  foreign key (user_id, account_id) references public.accounts (user_id, id),
  check (receipt_path is null or receipt_path like user_id::text || '/%')
);

create table public.transfers (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  from_account_id uuid not null,
  to_account_id   uuid,            -- set for account -> account
  recipient_name  text,            -- set for account -> another person
  amount          numeric(14,2) not null check (amount > 0),
  transfer_date   date not null default current_date,
  reason          text not null check (length(trim(reason)) > 0),
  receipt_path    text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  foreign key (user_id, from_account_id) references public.accounts (user_id, id),
  foreign key (user_id, to_account_id)   references public.accounts (user_id, id),
  check (num_nonnulls(to_account_id, nullif(trim(recipient_name), '')) = 1),
  check (to_account_id is distinct from from_account_id),
  check (receipt_path is null or receipt_path like user_id::text || '/%')
);

create table public.monthly_summaries (
  user_id      uuid not null references auth.users (id) on delete cascade,
  month        date not null,                     -- first day of month
  summary      jsonb not null,
  generated_at timestamptz not null default now(),
  primary key (user_id, month)
);

-- ---------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------
create index on public.expenses  (user_id, expense_date desc);
create index on public.expenses  (account_id);
create index on public.expenses  (category_id);
create index on public.incomes   (user_id, income_date desc);
create index on public.incomes   (account_id);
create index on public.transfers (user_id, transfer_date desc);
create index on public.transfers (from_account_id);
create index on public.transfers (to_account_id);

-- ---------------------------------------------------------------------
-- Balance maintenance (incremental, inside the same transaction)
-- ---------------------------------------------------------------------
create function private.adjust_balance(p_account uuid, p_delta numeric)
returns void language sql security definer set search_path = '' as $$
  update public.accounts
     set current_balance = current_balance + p_delta,
         updated_at = now()
   where id = p_account;
$$;

create function private.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- accounts: initial balance + opening_balance edits
create function private.accounts_balance()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.current_balance := new.opening_balance;
  elsif new.opening_balance is distinct from old.opening_balance then
    new.current_balance := new.current_balance + (new.opening_balance - old.opening_balance);
  end if;
  return new;
end $$;

create function private.expenses_balance()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    perform private.adjust_balance(old.account_id, old.amount);
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    perform private.adjust_balance(new.account_id, -new.amount);
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

create function private.incomes_balance()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    perform private.adjust_balance(old.account_id, -old.amount);
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    perform private.adjust_balance(new.account_id, new.amount);
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

create function private.transfers_balance()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    perform private.adjust_balance(old.from_account_id, old.amount);
    if old.to_account_id is not null then
      perform private.adjust_balance(old.to_account_id, -old.amount);
    end if;
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    perform private.adjust_balance(new.from_account_id, -new.amount);
    if new.to_account_id is not null then
      perform private.adjust_balance(new.to_account_id, new.amount);
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

-- transfers between accounts must share a currency
create function private.transfers_check_currency()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.to_account_id is not null and
     (select currency from public.accounts where id = new.from_account_id) is distinct from
     (select currency from public.accounts where id = new.to_account_id) then
    raise exception 'Transfers between accounts require the same currency';
  end if;
  return new;
end $$;

create trigger accounts_balance_trg
  before insert or update on public.accounts
  for each row execute function private.accounts_balance();
create trigger expenses_balance_trg
  after insert or update or delete on public.expenses
  for each row execute function private.expenses_balance();
create trigger incomes_balance_trg
  after insert or update or delete on public.incomes
  for each row execute function private.incomes_balance();
create trigger transfers_currency_trg
  before insert or update on public.transfers
  for each row execute function private.transfers_check_currency();
create trigger transfers_balance_trg
  after insert or update or delete on public.transfers
  for each row execute function private.transfers_balance();

create trigger accounts_touch  before update on public.accounts  for each row execute function private.touch_updated_at();
create trigger expenses_touch  before update on public.expenses  for each row execute function private.touch_updated_at();
create trigger incomes_touch   before update on public.incomes   for each row execute function private.touch_updated_at();
create trigger transfers_touch before update on public.transfers for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------
-- New user bootstrap: profile + default categories + a Cash account
-- ---------------------------------------------------------------------
create function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, new.raw_user_meta_data ->> 'display_name');

  insert into public.categories (user_id, name, is_default)
  select new.id, c, true
  from unnest(array['Food','Transportation','Shopping','Bills',
                    'Family Support','Entertainment','Other']) as c;

  insert into public.accounts (user_id, name, type)
  values (new.id, 'Cash', 'cash');

  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table public.profiles          enable row level security;
alter table public.accounts          enable row level security;
alter table public.categories        enable row level security;
alter table public.expenses          enable row level security;
alter table public.incomes           enable row level security;
alter table public.transfers         enable row level security;
alter table public.monthly_summaries enable row level security;

create policy profiles_select on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy profiles_update on public.profiles
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

do $$
declare t text;
begin
  foreach t in array array['accounts','categories','expenses','incomes','transfers'] loop
    execute format(
      'create policy %I on public.%I for all to authenticated
         using (user_id = (select auth.uid()))
         with check (user_id = (select auth.uid()))', t || '_own', t);
  end loop;
end $$;

create policy monthly_summaries_select on public.monthly_summaries
  for select to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- Privileges (lock down: no anon access, no direct balance writes)
-- ---------------------------------------------------------------------
revoke all on public.profiles, public.accounts, public.categories, public.expenses,
              public.incomes, public.transfers, public.monthly_summaries from anon;

revoke insert, delete on public.profiles from authenticated;
revoke update on public.profiles from authenticated;
grant  update (display_name) on public.profiles to authenticated;

revoke insert, update on public.accounts from authenticated;
grant  insert (name, type, currency, opening_balance) on public.accounts to authenticated;
grant  update (name, type, is_archived, opening_balance) on public.accounts to authenticated;

revoke insert, update, delete on public.monthly_summaries from authenticated;

-- ---------------------------------------------------------------------
-- Receipts storage (private bucket, files under <user_id>/...)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 10485760,
        array['image/jpeg','image/png','image/webp','image/heic','application/pdf'])
on conflict (id) do nothing;

create policy receipts_select on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy receipts_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'receipts' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy receipts_update on storage.objects for update to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy receipts_delete on storage.objects for delete to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------------------------------------------------------------------
-- Monthly analysis
-- ---------------------------------------------------------------------
create function private.build_monthly_summary(p_user uuid, p_month date)
returns jsonb language plpgsql stable security definer set search_path = '' as $fn$
declare
  v_start      date := date_trunc('month', p_month)::date;
  v_end        date := (date_trunc('month', p_month) + interval '1 month')::date;
  v_prev_start date := (date_trunc('month', p_month) - interval '1 month')::date;
  v_total      numeric;
  v_count      int;
  v_prev_total numeric;
begin
  select coalesce(sum(amount), 0), count(*) into v_total, v_count
    from public.expenses
   where user_id = p_user and expense_date >= v_start and expense_date < v_end;

  select coalesce(sum(amount), 0) into v_prev_total
    from public.expenses
   where user_id = p_user and expense_date >= v_prev_start and expense_date < v_start;

  return jsonb_build_object(
    'month', v_start,
    'total_spent', v_total,
    'expense_count', v_count,
    'total_income', (select coalesce(sum(amount), 0) from public.incomes
                      where user_id = p_user and income_date >= v_start and income_date < v_end),
    'sent_to_others', (select coalesce(sum(amount), 0) from public.transfers
                        where user_id = p_user and to_account_id is null
                          and transfer_date >= v_start and transfer_date < v_end),

    'by_category', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.total desc)
      from (
        select c.id as category_id,
               coalesce(c.name, 'Uncategorized') as name,
               sum(e.amount) as total,
               count(*) as count,
               round(100 * sum(e.amount) / nullif(v_total, 0), 1) as percent
          from public.expenses e
          left join public.categories c on c.id = e.category_id
         where e.user_id = p_user and e.expense_date >= v_start and e.expense_date < v_end
         group by c.id, c.name
      ) x), '[]'::jsonb),

    'by_account', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.expenses + x.sent_to_others desc)
      from (
        select a.id as account_id, a.name, a.currency,
               coalesce(e.spent, 0) as expenses,
               coalesce(t.sent, 0)  as sent_to_others
          from public.accounts a
          left join (select account_id, sum(amount) as spent
                       from public.expenses
                      where user_id = p_user and expense_date >= v_start and expense_date < v_end
                      group by account_id) e on e.account_id = a.id
          left join (select from_account_id, sum(amount) as sent
                       from public.transfers
                      where user_id = p_user and to_account_id is null
                        and transfer_date >= v_start and transfer_date < v_end
                      group by from_account_id) t on t.from_account_id = a.id
         where a.user_id = p_user and (e.spent is not null or t.sent is not null)
      ) x), '[]'::jsonb),

    'previous_month', jsonb_build_object(
      'month', v_prev_start,
      'total_spent', v_prev_total,
      'change_amount', v_total - v_prev_total,
      'change_percent', case when v_prev_total > 0
                             then round(100 * (v_total - v_prev_total) / v_prev_total, 1) end),

    'category_comparison', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.current_total desc)
      from (
        select name,
               coalesce(cur.total, 0)  as current_total,
               coalesce(prv.total, 0)  as previous_total,
               coalesce(cur.total, 0) - coalesce(prv.total, 0) as change_amount,
               case when prv.total > 0
                    then round(100 * (coalesce(cur.total, 0) - prv.total) / prv.total, 1) end as change_percent
          from (select coalesce(c.name, 'Uncategorized') as name, sum(e.amount) as total
                  from public.expenses e left join public.categories c on c.id = e.category_id
                 where e.user_id = p_user and e.expense_date >= v_start and e.expense_date < v_end
                 group by 1) cur
          full join (select coalesce(c.name, 'Uncategorized') as name, sum(e.amount) as total
                       from public.expenses e left join public.categories c on c.id = e.category_id
                      where e.user_id = p_user and e.expense_date >= v_prev_start and e.expense_date < v_start
                      group by 1) prv using (name)
      ) x), '[]'::jsonb),

    'daily', coalesce((
      select jsonb_agg(jsonb_build_object('date', d, 'total', t) order by d)
      from (select expense_date as d, sum(amount) as t
              from public.expenses
             where user_id = p_user and expense_date >= v_start and expense_date < v_end
             group by expense_date) x), '[]'::jsonb)
  );
end
$fn$;

-- Live summary for the signed-in user: supabase.rpc('monthly_summary', { p_month: '2026-12-01' })
create function public.monthly_summary(p_month date default current_date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  return private.build_monthly_summary(auth.uid(), p_month);
end $$;

-- Spending per month for the last N months (line/bar chart)
create function public.monthly_trend(p_months int default 12)
returns table (month_start date, total_spent numeric)
language sql stable set search_path = '' as $$
  select m::date, coalesce(sum(e.amount), 0)
    from generate_series(date_trunc('month', current_date) - make_interval(months => p_months - 1),
                         date_trunc('month', current_date),
                         interval '1 month') m
    left join public.expenses e
           on date_trunc('month', e.expense_date)::date = m::date
   group by m
   order by m;
$$;

-- Stored end-of-month snapshots (run by cron, or call manually)
create function private.snapshot_monthly_summaries(
  p_month date default (date_trunc('month', current_date) - interval '1 month')::date)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.monthly_summaries (user_id, month, summary)
  select u.user_id, date_trunc('month', p_month)::date,
         private.build_monthly_summary(u.user_id, p_month)
    from (select distinct user_id from public.expenses
           where expense_date >= date_trunc('month', p_month)
             and expense_date <  date_trunc('month', p_month) + interval '1 month') u
  on conflict (user_id, month)
  do update set summary = excluded.summary, generated_at = now();
end $$;

revoke all on function public.monthly_summary(date), public.monthly_trend(int) from public, anon;
grant execute on function public.monthly_summary(date), public.monthly_trend(int) to authenticated;

-- Balance audit: current_balance should always equal computed_balance
create view public.account_balance_audit with (security_invoker = true) as
select a.id as account_id, a.name, a.current_balance,
       a.opening_balance
       + coalesce((select sum(amount) from public.incomes   i where i.account_id      = a.id), 0)
       - coalesce((select sum(amount) from public.expenses  e where e.account_id      = a.id), 0)
       - coalesce((select sum(amount) from public.transfers t where t.from_account_id = a.id), 0)
       + coalesce((select sum(amount) from public.transfers t where t.to_account_id   = a.id), 0)
       as computed_balance
from public.accounts a;
revoke all on public.account_balance_audit from anon;

-- ---------------------------------------------------------------------
-- OPTIONAL: automatic snapshot on the 1st of every month (00:05 UTC).
-- Enable the pg_cron extension first (Dashboard > Database > Extensions).
-- ---------------------------------------------------------------------
-- select cron.schedule('monthly-summaries', '5 0 1 * *',
--                      $$select private.snapshot_monthly_summaries()$$);
