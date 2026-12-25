-- =====================================================================
-- Patch: multi-currency transfers
-- Run AFTER expense_tracker_schema.sql
--
-- Transfers between accounts now carry:
--   amount     = what leaves the source account (source currency)
--   to_amount  = what arrives in the destination account (destination currency)
--   exchange_rate (generated) = to_amount / amount
-- Same-currency transfers: to_amount is filled automatically (= amount).
-- Cross-currency transfers: to_amount is required.
-- Transfers to a person (recipient_name): to_amount stays NULL.
-- =====================================================================

-- 1. Balance function first, so the backfill below is net-zero on balances
create or replace function private.transfers_balance()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    perform private.adjust_balance(old.from_account_id, old.amount);
    if old.to_account_id is not null then
      perform private.adjust_balance(old.to_account_id, -coalesce(old.to_amount, old.amount));
    end if;
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    perform private.adjust_balance(new.from_account_id, -new.amount);
    if new.to_account_id is not null then
      perform private.adjust_balance(new.to_account_id, coalesce(new.to_amount, new.amount));
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

-- 2. Columns
alter table public.transfers
  add column to_amount numeric(14,2) check (to_amount > 0);

alter table public.transfers
  add column exchange_rate numeric
  generated always as (case when to_amount is not null then to_amount / amount end) stored;

-- 3. Validation / auto-fill (replaces the old same-currency-only check)
create or replace function private.transfers_check_currency()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_from char(3);
  v_to   char(3);
begin
  if new.to_account_id is null then
    new.to_amount := null;            -- transfer to a person
    return new;
  end if;

  select currency into v_from from public.accounts where id = new.from_account_id;
  select currency into v_to   from public.accounts where id = new.to_account_id;

  if v_from = v_to then
    if new.to_amount is not null and new.to_amount <> new.amount then
      raise exception 'Same-currency transfer: received amount must equal sent amount';
    end if;
    new.to_amount := new.amount;
  elsif new.to_amount is null then
    raise exception 'Cross-currency transfer (% -> %) requires to_amount', v_from, v_to;
  end if;
  return new;
end $$;

-- 4. Backfill existing account-to-account transfers (balances unchanged)
update public.transfers
   set to_amount = amount
 where to_account_id is not null and to_amount is null;

-- 5. Updated balance audit
create or replace view public.account_balance_audit with (security_invoker = true) as
select a.id as account_id, a.name, a.current_balance,
       a.opening_balance
       + coalesce((select sum(amount)    from public.incomes   i where i.account_id      = a.id), 0)
       - coalesce((select sum(amount)    from public.expenses  e where e.account_id      = a.id), 0)
       - coalesce((select sum(amount)    from public.transfers t where t.from_account_id = a.id), 0)
       + coalesce((select sum(to_amount) from public.transfers t where t.to_account_id   = a.id), 0)
       as computed_balance
from public.accounts a;

-- Example (USD account -> SDG account, 100 USD sent, 60,000 SDG received):
-- insert into public.transfers (from_account_id, to_account_id, amount, to_amount, reason)
-- values ('<usd-account-id>', '<sdg-account-id>', 100, 60000, 'Currency exchange');
