'use client';
import { useState } from 'react';
import { useStore } from '@/lib/store';
import { Tx, iso, uid } from '@/lib/calc';
import { Field, Modal } from './ui';

export default function TxForm() {
  const { d, up, rate, form, closeForm } = useStore();
  const ed = form?.tx;
  const accs = d.accounts.filter(a => !a.archived || a.id === ed?.accountId || a.id === ed?.toAccountId);
  const [type, setType] = useState<Tx['type']>(ed?.type ?? form?.type ?? 'expense');
  const [f, setF] = useState({
    amount: ed ? String(ed.amount) : '', accountId: ed?.accountId ?? accs[0]?.id ?? '', toAccountId: ed?.toAccountId ?? '',
    categoryId: ed?.categoryId ?? '', date: ed?.date ?? iso(new Date()), description: ed?.description ?? '',
    rate: String(ed?.rate ?? rate), receipt: ed?.receipt ?? '',
  });
  const [rcv, setRcv] = useState<string | null>(ed?.toAmount != null ? String(ed.toAmount) : null);
  const set = (k: string, v: string) => setF(p => ({ ...p, [k]: v }));

  const from = accs.find(a => a.id === f.accountId);
  const to = accs.find(a => a.id === f.toAccountId);
  const cross = type === 'transfer' && !!from && !!to && from.currency !== to.currency;
  const amt = parseFloat(f.amount) || 0;
  const rt = parseFloat(f.rate) || 0;
  const auto = cross && from ? (from.currency === 'USD' ? amt * rt : rt ? amt / rt : 0) : amt;
  const recv = cross ? (rcv !== null ? parseFloat(rcv) || 0 : Math.round(auto * 100) / 100) : amt;
  const cats = d.categories.filter(c => c.kind === type);
  const cid = cats.some(c => c.id === f.categoryId) ? f.categoryId : cats[0]?.id;

  const save = () => {
    if (amt <= 0 || !from) return alert('Enter an amount and choose an account.');
    if (type === 'transfer' && (!to || to.id === from.id)) return alert('Choose a different destination account.');
    if (cross && (rt <= 0 || recv <= 0)) return alert('Enter a valid exchange rate.');
    const base = { id: ed?.id ?? uid(), type, date: f.date, amount: amt, currency: from.currency, accountId: from.id,
      description: f.description.trim() || (type === 'transfer' ? 'Transfer' : type === 'income' ? 'Income' : 'Expense'),
      receipt: f.receipt || undefined };
    const t = (type === 'transfer'
      ? { ...base, toAccountId: to!.id, toAmount: recv, rate: cross ? rt : undefined }
      : { ...base, categoryId: cid, rate: ed?.rate ?? rate }) as Tx;
    up(x => ({ ...x, txs: ed ? x.txs.map(o => (o.id === t.id ? t : o)) : [t, ...x.txs] }));
    closeForm();
  };

  const onFile = (file?: File) => {
    if (!file) return;
    if (file.size > 1_500_000) return alert('Receipt must be under 1.5 MB.');
    const r = new FileReader();
    r.onload = () => set('receipt', String(r.result));
    r.readAsDataURL(file);
  };

  return (
    <Modal title={ed ? 'Edit transaction' : 'New transaction'} onClose={closeForm}>
      <div className="mb-4 grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
        {(['income', 'expense', 'transfer'] as const).map(k => (
          <button key={k} disabled={!!ed && ed.type !== k} onClick={() => { setType(k); set('categoryId', ''); }}
            className={`rounded-lg py-2 text-sm font-medium capitalize disabled:opacity-40 ${type === k ? 'bg-white shadow dark:bg-slate-900' : ''}`}>{k}</button>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Amount"><input className="inp" type="number" min="0" step="any" inputMode="decimal" value={f.amount} onChange={e => { set('amount', e.target.value); setRcv(null); }} /></Field>
        <Field label="Currency"><input className="inp" readOnly value={from?.currency ?? ''} /></Field>
        <Field label={type === 'income' ? 'Destination account' : 'Source account'}>
          <select className="inp" value={f.accountId} onChange={e => { set('accountId', e.target.value); setRcv(null); }}>
            {accs.map(a => <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>)}
          </select>
        </Field>
        {type === 'transfer' ? (
          <Field label="Destination account">
            <select className="inp" value={f.toAccountId} onChange={e => { set('toAccountId', e.target.value); setRcv(null); }}>
              <option value="">Select…</option>
              {accs.filter(a => a.id !== f.accountId).map(a => <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>)}
            </select>
          </Field>
        ) : (
          <Field label={type === 'income' ? 'Income category' : 'Expense category'}>
            <select className="inp" value={cid} onChange={e => set('categoryId', e.target.value)}>
              {cats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
        )}
        {cross && (
          <>
            <Field label="Exchange rate (1 USD = ? SDG)"><input className="inp" type="number" min="0" step="any" value={f.rate} onChange={e => { set('rate', e.target.value); setRcv(null); }} /></Field>
            <Field label={`Amount received (${to!.currency})`}><input className="inp" type="number" min="0" step="any" value={rcv ?? String(recv)} onChange={e => setRcv(e.target.value)} /></Field>
          </>
        )}
        <Field label={type === 'transfer' ? 'Transfer date' : 'Date'}><input className="inp" type="date" value={f.date} onChange={e => set('date', e.target.value)} /></Field>
        <Field label="Receipt (image or PDF)"><input className="inp" type="file" accept="image/*,application/pdf" onChange={e => onFile(e.target.files?.[0])} /></Field>
      </div>
      <div className="mt-3">
        <Field label={type === 'transfer' ? 'Transfer reason' : 'Description'}><input className="inp" value={f.description} onChange={e => set('description', e.target.value)} /></Field>
      </div>
      {f.receipt && <p className="mt-2 text-xs text-teal-600">Receipt attached · <button className="underline" onClick={() => set('receipt', '')}>remove</button></p>}
      <div className="mt-5 flex justify-end gap-2">
        <button className="btn" onClick={closeForm}>Cancel</button>
        <button className="btn-p" onClick={save}>Save</button>
      </div>
    </Modal>
  );
}
