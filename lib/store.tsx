'use client';
import { createContext, ReactNode, useContext, useEffect, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { Account, Category, Cur, Data, Tx, convert, latestRate } from './calc';
import Auth from '@/components/Auth';

interface FormState { tx?: Tx; type?: Tx['type'] }
interface Store {
  d: Data; up: (f: (d: Data) => Data) => void; rate: number;
  conv: (amount: number, from: Cur, rate?: number) => number;
  form: FormState | null; openForm: (tx?: Tx, type?: Tx['type']) => void; closeForm: () => void;
  email: string; name: string; setName: (n: string) => Promise<string | null>; signOut: () => void;
}
const Ctx = createContext<Store>(null as unknown as Store);
export const useStore = () => useContext(Ctx);

/* ---------- Supabase <-> app mapping ---------- */
const num = (x: unknown) => Number(x);

async function load(): Promise<Data> {
  const q = (t: string) => supabase.from(t).select('*');
  const [a, c, e, i, t, r, pi, pe, ln, lp] = await Promise.all([q('accounts'), q('categories'), q('expenses'), q('incomes'), q('transfers'), q('exchange_rates'), q('price_items'), q('price_entries'), q('loans'), q('loan_payments')]);
  const err = [a, c, e, i, t, r, pi, pe, ln, lp].find(x => x.error)?.error;
  if (err) throw new Error(err.message);
  const accounts: Account[] = a.data!.map(x => ({ id: x.id, name: x.name, type: x.type, currency: x.currency, opening: num(x.opening_balance), archived: x.is_archived }));
  const categories: Category[] = c.data!.map(x => ({ id: x.id, name: x.name, kind: x.kind, system: x.is_system }));
  const cur = (id?: string) => accounts.find(y => y.id === id)?.currency ?? 'SDG';
  const txs: Tx[] = [
    ...e.data!.map(x => ({ id: x.id, type: 'expense' as const, date: x.expense_date, amount: num(x.amount), currency: cur(x.account_id), accountId: x.account_id, categoryId: x.category_id ?? undefined, rate: x.rate != null ? num(x.rate) : undefined, description: x.description, receipt: x.receipt_path ?? undefined, notes: x.notes ?? undefined, feeFor: x.fee_for_id ? { type: x.fee_for_type, id: x.fee_for_id } : undefined })),
    ...i.data!.map(x => ({ id: x.id, type: 'income' as const, date: x.income_date, amount: num(x.amount), currency: cur(x.account_id), accountId: x.account_id, categoryId: x.category_id ?? undefined, rate: x.rate != null ? num(x.rate) : undefined, description: x.source, receipt: x.receipt_path ?? undefined, notes: x.notes ?? undefined })),
    ...t.data!.map(x => {
      const amt = num(x.amount), to = x.to_amount != null ? num(x.to_amount) : undefined;
      const cross = to != null && x.to_account_id && cur(x.from_account_id) !== cur(x.to_account_id);
      return { id: x.id, type: 'transfer' as const, date: x.transfer_date, amount: amt, currency: cur(x.from_account_id), accountId: x.from_account_id, toAccountId: x.to_account_id ?? undefined, toAmount: to, rate: cross ? (cur(x.from_account_id) === 'USD' ? to! / amt : amt / to!) : undefined, description: x.reason, receipt: x.receipt_path ?? undefined, notes: x.notes ?? undefined };
    }),
  ];
  return { accounts, categories, txs, rates: r.data!.map(x => ({ id: x.id, date: x.effective_date, usdSdg: num(x.usd_sdg) })),
    items: pi.data!.map(x => ({ id: x.id, kind: x.index_type, name: x.name, unit: x.unit, weight: num(x.weight), active: x.is_active, sort: x.sort_order })),
    prices: pe.data!.map(x => ({ id: x.id, itemId: x.item_id, month: x.month, price: num(x.price) })),
    loans: ln.data!.map(x => ({ id: x.id, direction: x.direction, person: x.person, accountId: x.account_id, amount: num(x.amount), date: x.loan_date, notes: x.notes ?? undefined })),
    payments: lp.data!.map(x => ({ id: x.id, loanId: x.loan_id, accountId: x.account_id, direction: x.direction, amount: num(x.amount), date: x.payment_date, notes: x.notes ?? undefined })), rep: 'SDG' };
}

const toRow = (t: Tx): { tbl: string; row: Record<string, unknown> } => {
  const common = { id: t.id, amount: t.amount, receipt_path: t.receipt ?? null, notes: t.notes ?? null };
  if (t.type === 'expense') return { tbl: 'expenses', row: { ...common, account_id: t.accountId, category_id: t.categoryId ?? null, expense_date: t.date, description: t.description, rate: t.rate ?? null, fee_for_type: t.feeFor?.type ?? null, fee_for_id: t.feeFor?.id ?? null } };
  if (t.type === 'income') return { tbl: 'incomes', row: { ...common, account_id: t.accountId, category_id: t.categoryId ?? null, income_date: t.date, source: t.description, rate: t.rate ?? null } };
  return { tbl: 'transfers', row: { ...common, from_account_id: t.accountId, to_account_id: t.toAccountId, to_amount: t.toAmount ?? null, transfer_date: t.date, reason: t.description } };
};
const tblOf = (t: Tx) => (t.type === 'expense' ? 'expenses' : t.type === 'income' ? 'incomes' : 'transfers');

async function upload(t: Tx, userId: string) {
  const blob = await (await fetch(t.receipt!)).blob();
  const ext = (blob.type.split('/')[1] || 'bin').replace('jpeg', 'jpg');
  const path = `${userId}/${t.id}-${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from('receipts').upload(path, blob, { contentType: blob.type });
  if (error) throw new Error(error.message);
  return path;
}

// Push the difference between two states to Supabase. Returns the state with uploaded receipts swapped for storage paths.
async function sync(a: Data, b: Data, userId: string): Promise<Data> {
  const run = async (p: PromiseLike<{ error: { message: string } | null }>) => { const { error } = await p; if (error) throw new Error(error.message); };
  const diff = <T extends { id: string }>(x: T[], y: T[]) => ({
    add: y.filter(n => !x.some(o => o.id === n.id)),
    del: x.filter(o => !y.some(n => n.id === o.id)),
    chg: y.filter(n => { const o = x.find(m => m.id === n.id); return !!o && JSON.stringify(o) !== JSON.stringify(n); }),
  });
  const A = diff(a.accounts, b.accounts), C = diff(a.categories, b.categories), R = diff(a.rates, b.rates), T = diff(a.txs, b.txs), PI = diff(a.items, b.items), PE = diff(a.prices, b.prices), L = diff(a.loans, b.loans), P = diff(a.payments, b.payments);
  for (const x of A.add) await run(supabase.from('accounts').insert({ id: x.id, name: x.name, type: x.type, currency: x.currency, opening_balance: x.opening }));
  for (const x of A.chg) await run(supabase.from('accounts').update({ name: x.name, type: x.type, currency: x.currency, opening_balance: x.opening, is_archived: !!x.archived }).eq('id', x.id));
  for (const x of C.add) await run(supabase.from('categories').insert({ id: x.id, name: x.name, kind: x.kind }));
  for (const x of C.chg) await run(supabase.from('categories').update({ name: x.name }).eq('id', x.id));
  for (const x of R.add) await run(supabase.from('exchange_rates').insert({ id: x.id, effective_date: x.date, usd_sdg: x.usdSdg }));
  for (const x of PI.add) await run(supabase.from('price_items').insert({ id: x.id, index_type: x.kind, name: x.name, unit: x.unit, weight: x.weight, sort_order: x.sort, is_active: x.active }));
  for (const x of PI.chg) await run(supabase.from('price_items').update({ name: x.name, unit: x.unit, weight: x.weight, sort_order: x.sort, is_active: x.active }).eq('id', x.id));
  for (const x of PE.add) await run(supabase.from('price_entries').insert({ id: x.id, item_id: x.itemId, month: x.month, price: x.price }));
  for (const x of PE.chg) await run(supabase.from('price_entries').update({ price: x.price }).eq('id', x.id));
  for (const x of L.add) await run(supabase.from('loans').insert({ id: x.id, direction: x.direction, person: x.person, account_id: x.accountId, amount: x.amount, loan_date: x.date, notes: x.notes ?? null }));
  for (const x of L.chg) await run(supabase.from('loans').update({ person: x.person, account_id: x.accountId, amount: x.amount, loan_date: x.date, notes: x.notes ?? null }).eq('id', x.id));
  for (const x of P.add) await run(supabase.from('loan_payments').insert({ id: x.id, loan_id: x.loanId, account_id: x.accountId, amount: x.amount, payment_date: x.date, notes: x.notes ?? null }));
  for (const x of P.chg) await run(supabase.from('loan_payments').update({ account_id: x.accountId, amount: x.amount, payment_date: x.date, notes: x.notes ?? null }).eq('id', x.id));
  let out = b;
  for (const t of [...T.add, ...T.chg]) {
    let tx = t;
    if (t.receipt?.startsWith('data:')) {
      tx = { ...t, receipt: await upload(t, userId) };
      out = { ...out, txs: out.txs.map(o => (o.id === t.id ? tx : o)) };
    }
    const { tbl, row } = toRow(tx);
    await run(T.add.includes(t) ? supabase.from(tbl).insert(row) : supabase.from(tbl).update(row).eq('id', t.id));
  }
  for (const o of T.del) {
    await run(supabase.from(tblOf(o)).delete().eq('id', o.id));
    if (o.receipt && !o.receipt.startsWith('data:')) await supabase.storage.from('receipts').remove([o.receipt]);
  }
  for (const x of C.del) await run(supabase.from('categories').delete().eq('id', x.id));
  for (const x of R.del) await run(supabase.from('exchange_rates').delete().eq('id', x.id));
  for (const x of P.del) await run(supabase.from('loan_payments').delete().eq('id', x.id));
  for (const x of L.del) await run(supabase.from('loans').delete().eq('id', x.id));
  for (const x of PE.del) await run(supabase.from('price_entries').delete().eq('id', x.id));
  for (const x of PI.del) await run(supabase.from('price_items').delete().eq('id', x.id));
  return out;
}

/* ---------- Provider ---------- */
export function Provider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [d, setD] = useState<Data | null>(null);
  const [name, setNameState] = useState('');
  const [form, setForm] = useState<FormState | null>(null);
  const dRef = useRef<Data | null>(null);
  const snap = useRef<Data | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const userId = session?.user.id;

  const commit = (x: Data | null) => { dRef.current = x; setD(x); };

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((ev, s) => {
      setSession(s);
      if (ev === 'PASSWORD_RECOVERY') window.location.assign('/settings');
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const reload = async () => {
    try {
      const x = await load();
      x.rep = (localStorage.getItem('hisabi.rep') as Cur) || 'SDG';
      snap.current = x; commit(x);
      const p = await supabase.from('profiles').select('display_name').maybeSingle();
      setNameState(p.data?.display_name ?? '');
    } catch (e) { alert('Could not load data: ' + (e as Error).message); }
  };
  useEffect(() => { if (userId) reload(); else { commit(null); snap.current = null; } }, [userId]);

  if (session === undefined) return null;
  if (!session) return <Auth />;
  if (!d) return <p className="p-8 text-sm text-slate-500">Loading your data…</p>;

  const up = (f: (x: Data) => Data) => {
    const prev = dRef.current!, next = f(prev);
    commit(next);
    if (next.rep !== prev.rep) localStorage.setItem('hisabi.rep', next.rep);
    queue.current = queue.current.then(async () => {
      try {
        const out = await sync(snap.current!, next, userId!);
        snap.current = out;
        const cur = dRef.current!;
        commit({ ...cur, txs: cur.txs.map(t => { const o = out.txs.find(z => z.id === t.id); return o && t.receipt?.startsWith('data:') ? { ...t, receipt: o.receipt } : t; }) });
      } catch (e) { alert('Save failed: ' + (e as Error).message); await reload(); }
    });
  };
  const setName = async (n: string) => {
    const { error } = await supabase.from('profiles').update({ display_name: n || null }).eq('id', userId!);
    if (!error) setNameState(n);
    return error ? error.message : null;
  };
  const rate = latestRate(d.rates);
  const conv = (a: number, from: Cur, r: number = rate) => convert(a, from, d.rep, r);
  return (
    <Ctx.Provider value={{ d, up, rate, conv, form, openForm: (tx, type) => setForm({ tx, type }), closeForm: () => setForm(null),
      email: session.user.email ?? '', name, setName, signOut: () => { supabase.auth.signOut(); } }}>
      {children}
    </Ctx.Provider>
  );
}
