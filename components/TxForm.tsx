'use client';
import { useState } from 'react';
import { useStore } from '@/lib/store';
import { Account, Tx, buildFee, iso, uid } from '@/lib/calc';
import { Field, Modal } from './ui';

export default function TxForm() {
  const { d, up, rate, form, closeForm } = useStore();
  const ed = form?.tx;
  const existingFee = ed ? d.txs.find(x => x.feeFor?.id === ed.id) : undefined;
  const accs = d.accounts.filter(a => !a.archived || a.id === ed?.accountId || a.id === ed?.toAccountId);
  const [type, setType] = useState<Tx['type']>(ed?.type ?? form?.type ?? 'expense');
  const [f, setF] = useState({
    amount: ed ? String(ed.amount) : '', accountId: ed?.accountId ?? accs[0]?.id ?? '', toAccountId: ed?.toAccountId ?? '',
    categoryId: ed ? ed.categoryId ?? '__none' : '', date: ed?.date ?? iso(new Date()), description: ed?.description ?? '',
    rate: String(ed?.rate ?? rate), receipt: ed?.receipt ?? '', notes: ed?.notes ?? '',
    fee: existingFee ? String(existingFee.amount) : '', feeAccountId: existingFee?.accountId ?? '',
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
  const cats = d.categories.filter(c => c.kind === type && !c.system);
  const cid = f.categoryId === '__none' ? undefined : cats.some(c => c.id === f.categoryId) ? f.categoryId : cats[0]?.id;
  // Accounts that can carry a fee: never cash.
  const cands = (type === 'transfer' ? [from, to] : [from]).filter((a): a is Account => !!a && a.type !== 'cash');
  const feeAcc = cands.find(a => a.id === f.feeAccountId) ?? cands[0];

  const save = () => {
    if (amt <= 0 || !from) return alert('Enter an amount and choose an account.');
    if (type === 'transfer' && (!to || to.id === from.id)) return alert('Choose a different destination account.');
    if (cross && (rt <= 0 || recv <= 0)) return alert('Enter a valid exchange rate.');
    const feeNum = f.fee.trim() === '' ? 0 : parseFloat(f.fee);
    if (Number.isNaN(feeNum) || feeNum < 0) return alert('Enter a valid fee.');
    const base = { id: ed?.id ?? uid(), type, date: f.date, amount: amt, currency: from.currency, accountId: from.id,
      description: f.description.trim() || (type === 'transfer' ? 'Transfer' : type === 'income' ? 'Income' : 'Expense'),
      receipt: f.receipt || undefined, notes: f.notes.trim() || undefined };
    const t = (type === 'transfer'
      ? { ...base, toAccountId: to!.id, toAmount: recv, rate: cross ? rt : undefined }
      : { ...base, categoryId: cid, rate: ed?.rate ?? rate }) as Tx;
    const feeTx = buildFee({ amount: feeNum, acc: feeAcc, cat: d.categories.find(c => c.system), date: f.date, rate, existing: existingFee, parent: { type, id: t.id }, desc: t.description });
    if (feeNum > 0 && feeAcc && !feeTx) return alert('Fee category not found. Reload the app.');
    up(x => {
      const txs = (ed ? x.txs.map(o => (o.id === t.id ? t : o)) : [t, ...x.txs]).filter(o => o.id !== existingFee?.id);
      return { ...x, txs: feeTx ? [feeTx, ...txs] : txs };
    });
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
            <select className="inp" value={cid ?? '__none'} onChange={e => set('categoryId', e.target.value)}>
              <option value="__none">No category</option>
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
      <div className="mt-3 space-y-3">
        <Field label={type === 'transfer' ? 'Transfer reason' : 'Description'}><input className="inp" value={f.description} onChange={e => set('description', e.target.value)} /></Field>
        <Field label="Notes (optional)"><textarea className="inp" rows={2} value={f.notes} onChange={e => set('notes', e.target.value)} /></Field>
      </div>
      {cands.length > 0 ? (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field label={`Transaction fee (${feeAcc!.currency}), optional`}>
            <input className="inp" type="number" min="0" step="any" inputMode="decimal" placeholder="0" value={f.fee} onChange={e => set('fee', e.target.value)} />
          </Field>
          {cands.length > 1 && (
            <Field label="Fee charged to">
              <select className="inp" value={feeAcc!.id} onChange={e => set('feeAccountId', e.target.value)}>
                {cands.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </Field>
          )}
        </div>
      ) : from && <p className="mt-3 text-xs text-slate-500">Cash payments have no transaction fee.</p>}
      {f.receipt && <p className="mt-2 text-xs text-teal-600">Receipt attached · <button className="underline" onClick={() => set('receipt', '')}>remove</button></p>}
      <div className="mt-5 flex justify-end gap-2">
        <button className="btn" onClick={closeForm}>Cancel</button>
        <button className="btn-p" onClick={save}>Save</button>
      </div>
    </Modal>
  );
}
