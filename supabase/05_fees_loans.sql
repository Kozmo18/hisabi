-- Run after 04_price_indexes.sql
-- Notes, linked transaction fees, protected fee category, loans and repayments.

alter table public.expenses  add column notes text;
alter table public.transfers add column notes text;
alter table public.expenses  add column fee_for_type text
  check (fee_for_type in ('expense','income','transfer','loan','loan_payment'));
alter table public.expenses  add column fee_for_id uuid;
alter table public.expenses  add constraint expenses_fee_link_chk
  check ((fee_for_type is null) = (fee_for_id is null));
create index on public.expenses (fee_for_id) where fee_for_id is not null;
alter table public.categories add column is_system boolean not null default false;

insert into public.categories (user_id, name, kind, is_default, is_system)
select id, 'Transaction Fees', 'expense', true, true from auth.users
on conflict (user_id, kind, name) do update set is_system = true;

create function private.protect_system_category()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.is_system and pg_trigger_depth() = 1 then
    raise exception 'The Transaction Fees category cannot be deleted';
  end if;
  return old;
end $$;
create trigger categories_protect before delete on public.categories
  for each row execute function private.protect_system_category();

revoke insert, update on public.categories from authenticated;
grant insert (id, name, kind, icon, color) on public.categories to authenticated;
grant update (name, icon, color) on public.categories to authenticated;

create function private.expenses_fee_rules()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.fee_for_id is not null then
    if (select type from public.accounts where id = new.account_id) = 'cash' then
      raise exception 'Cash transactions have no transaction fee';
    end if;
    new.category_id := (select id from public.categories where user_id = new.user_id and is_system limit 1);
  end if;
  return new;
end $$;
create trigger expenses_fee_rules_trg before insert or update on public.expenses
  for each row execute function private.expenses_fee_rules();

create table public.loans (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  direction  text not null check (direction in ('lent', 'borrowed')),
  person     text not null check (length(trim(person)) > 0),
  account_id uuid not null,
  amount     numeric(14,2) not null check (amount > 0),
  loan_date  date not null default current_date,
  notes      text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id),
  foreign key (user_id, account_id) references public.accounts (user_id, id)
);
create table public.loan_payments (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  loan_id      uuid not null,
  account_id   uuid not null,
  direction    text not null check (direction in ('lent', 'borrowed')),
  amount       numeric(14,2) not null check (amount > 0),
  payment_date date not null default current_date,
  notes        text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  foreign key (user_id, loan_id) references public.loans (user_id, id) on delete cascade,
  foreign key (user_id, account_id) references public.accounts (user_id, id)
);
create index on public.loans (user_id, loan_date desc);
create index on public.loan_payments (loan_id);
create index on public.loan_payments (account_id);

create function private.loan_payments_validate()
returns trigger language plpgsql security definer set search_path = '' as $$
declare l public.loans; v_paid numeric;
begin
  select * into l from public.loans where id = new.loan_id;
  if not found then raise exception 'Loan not found'; end if;
  new.direction := l.direction;
  if (select currency from public.accounts where id = l.account_id)
     is distinct from (select currency from public.accounts where id = new.account_id) then
    raise exception 'The repayment account must use the same currency as the loan';
  end if;
  select coalesce(sum(amount), 0) into v_paid from public.loan_payments
   where loan_id = new.loan_id and id is distinct from new.id;
  if v_paid + new.amount > l.amount then
    raise exception 'Repayment exceeds the outstanding amount';
  end if;
  return new;
end $$;
create trigger loan_payments_validate_trg before insert or update on public.loan_payments
  for each row execute function private.loan_payments_validate();

create function private.loans_validate()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.loan_payments where loan_id = old.id) then
    if new.direction <> old.direction then raise exception 'Cannot change direction after repayments'; end if;
    if (select currency from public.accounts where id = new.account_id)
       is distinct from (select currency from public.accounts where id = old.account_id) then
      raise exception 'Cannot change the loan currency after repayments';
    end if;
    if new.amount < (select sum(amount) from public.loan_payments where loan_id = old.id) then
      raise exception 'Loan amount cannot be less than what was already repaid';
    end if;
  end if;
  return new;
end $$;
create trigger loans_validate_trg before update on public.loans
  for each row execute function private.loans_validate();

create function private.loans_balance()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    perform private.adjust_balance(old.account_id, case when old.direction = 'lent' then old.amount else -old.amount end);
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    perform private.adjust_balance(new.account_id, case when new.direction = 'lent' then -new.amount else new.amount end);
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
create trigger loans_balance_trg after insert or update or delete on public.loans
  for each row execute function private.loans_balance();

create function private.loan_payments_balance()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    perform private.adjust_balance(old.account_id, case when old.direction = 'lent' then -old.amount else old.amount end);
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    perform private.adjust_balance(new.account_id, case when new.direction = 'lent' then new.amount else -new.amount end);
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
create trigger loan_payments_balance_trg after insert or update or delete on public.loan_payments
  for each row execute function private.loan_payments_balance();

create trigger loans_touch before update on public.loans
  for each row execute function private.touch_updated_at();
create trigger loan_payments_touch before update on public.loan_payments
  for each row execute function private.touch_updated_at();

create function private.delete_linked_fees()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.expenses where fee_for_type = tg_argv[0] and fee_for_id = old.id;
  return old;
end $$;
create trigger expenses_del_fees after delete on public.expenses for each row execute function private.delete_linked_fees('expense');
create trigger incomes_del_fees after delete on public.incomes for each row execute function private.delete_linked_fees('income');
create trigger transfers_del_fees after delete on public.transfers for each row execute function private.delete_linked_fees('transfer');
create trigger loans_del_fees after delete on public.loans for each row execute function private.delete_linked_fees('loan');
create trigger loan_payments_del_fees after delete on public.loan_payments for each row execute function private.delete_linked_fees('loan_payment');

alter table public.loans enable row level security;
alter table public.loan_payments enable row level security;
create policy loans_own on public.loans for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy loan_payments_own on public.loan_payments for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.loans, public.loan_payments from anon;
grant select, insert, update, delete on public.loans, public.loan_payments to authenticated;

create or replace view public.account_balance_audit with (security_invoker = true) as
select a.id as account_id, a.name, a.current_balance,
       a.opening_balance
       + coalesce((select sum(amount)    from public.incomes   i where i.account_id      = a.id), 0)
       - coalesce((select sum(amount)    from public.expenses  e where e.account_id      = a.id), 0)
       - coalesce((select sum(amount)    from public.transfers t where t.from_account_id = a.id), 0)
       + coalesce((select sum(to_amount) from public.transfers t where t.to_account_id   = a.id), 0)
       - coalesce((select sum(amount) from public.loans l where l.account_id = a.id and l.direction = 'lent'), 0)
       + coalesce((select sum(amount) from public.loans l where l.account_id = a.id and l.direction = 'borrowed'), 0)
       + coalesce((select sum(amount) from public.loan_payments p where p.account_id = a.id and p.direction = 'lent'), 0)
       - coalesce((select sum(amount) from public.loan_payments p where p.account_id = a.id and p.direction = 'borrowed'), 0)
       as computed_balance
from public.accounts a;

create view public.loan_balances with (security_invoker = true) as
select l.id as loan_id, l.direction, l.person, l.account_id, a.currency, l.amount, l.loan_date,
       coalesce(sum(p.amount), 0) as repaid,
       l.amount - coalesce(sum(p.amount), 0) as outstanding
from public.loans l
join public.accounts a on a.id = l.account_id
left join public.loan_payments p on p.loan_id = l.id
group by l.id, a.currency;
revoke all on public.loan_balances from anon;
grant select on public.loan_balances to authenticated;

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
  insert into public.categories (user_id, name, kind, is_default, is_system)
  values (new.id, 'Transaction Fees', 'expense', true, true);

  insert into public.accounts (user_id, name, type) values (new.id, 'Cash', 'cash');
  perform private.seed_price_items(new.id);
  return new;
end $$;
