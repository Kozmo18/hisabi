'use client';
import { useState } from 'react';
import { Archive, ArchiveRestore, History, Pencil, Plus } from 'lucide-react';
import { useStore } from '@/lib/store';
import { Account, Cur, balance, fmt, uid } from '@/lib/calc';
import { AccIcon, Field, Modal } from '@/components/ui';
import TxItem from '@/components/TxItem';

function AccountForm({ a, onClose }: { a?: Account; onClose: () => void }) {
  const { d, up } = useStore();
  const [f, setF] = useState<{ name: string; type: Account['type']; currency: Cur; opening: string }>({
    name: a?.name ?? '', type: a?.type ?? 'cash', currency: a?.currency ?? 'SDG', opening: String(a?.opening ?? 0),
  });
  const locked = !!a && d.txs.some(t => t.accountId === a.id || t.toAccountId === a.id);
  const save = () => {
    if (!f.name.trim()) return alert('Enter an account name.');
    const n: Account = { id: a?.id ?? uid(), name: f.name.trim(), type: f.type, currency: f.currency, opening: parseFloat(f.opening) || 0, archived: a?.archived };
    up(x => ({ ...x, accounts: a ? x.accounts.map(y => (y.id === n.id ? n : y)) : [...x.accounts, n] }));
    onClose();
  };
  return (
    <Modal title={a ? 'Edit account' : 'New account'} onClose={onClose}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name"><input className="inp" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Type">
          <select className="inp" value={f.type} onChange={e => setF({ ...f, type: e.target.value as Account['type'] })}>
            <option value="cash">Cash</option><option value="bank">Bank</option><option value="savings">Savings</option><option value="other">Other</option>
          </select>
        </Field>
        <Field label={locked ? 'Currency (locked: has transactions)' : 'Currency'}>
          <select className="inp" disabled={locked} value={f.currency} onChange={e => setF({ ...f, currency: e.target.value as Cur })}><option>SDG</option><option>USD</option></select>
        </Field>
        <Field label="Initial balance"><input className="inp" type="number" step="any" value={f.opening} onChange={e => setF({ ...f, opening: e.target.value })} /></Field>
      </div>
      <div className="mt-5 flex justify-end gap-2"><button className="btn" onClick={onClose}>Cancel</button><button className="btn-p" onClick={save}>Save</button></div>
    </Modal>
  );
}

export default function Accounts() {
  const { d, up } = useStore();
  const [edit, setEdit] = useState<Account | 'new' | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const selected = d.accounts.find(a => a.id === sel);
  const hist = d.txs.filter(t => t.accountId === sel || t.toAccountId === sel).sort((a, b) => b.date.localeCompare(a.date));
  const loanRows = [
    ...d.loans.filter(l => l.accountId === sel).map(l => ({ date: l.date, text: `${l.direction === 'lent' ? 'Lent to' : 'Borrowed from'} ${l.person}`, amt: l.direction === 'lent' ? -l.amount : l.amount })),
    ...d.payments.filter(p => p.accountId === sel).map(p => ({ date: p.date, text: `Repayment ${p.direction === 'lent' ? 'from' : 'to'} ${d.loans.find(x => x.id === p.loanId)?.person ?? ''}`, amt: p.direction === 'lent' ? p.amount : -p.amount })),
  ].sort((a, b) => b.date.localeCompare(a.date));
  return (
    <div className="space-y-4">
      <div className="flex justify-end"><button className="btn-p" onClick={() => setEdit('new')}><Plus size={16} />New account</button></div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {d.accounts.map(a => (
          <div key={a.id} className={`card ${a.archived ? 'opacity-60' : ''}`}>
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-teal-50 text-teal-600 dark:bg-teal-950"><AccIcon type={a.type} /></span>
              <div className="min-w-0"><p className="truncate font-medium">{a.name}</p><p className="text-xs capitalize text-slate-500">{a.type} · {a.currency}{a.archived ? ' · archived' : ''}</p></div>
            </div>
            <p className="mt-3 text-2xl font-semibold">{fmt(balance(a, d), a.currency)}</p>
            <div className="mt-3 flex gap-2">
              <button className="btn flex-1" onClick={() => setSel(sel === a.id ? null : a.id)}><History size={14} />History</button>
              <button className="btn px-2.5" aria-label="Edit" onClick={() => setEdit(a)}><Pencil size={14} /></button>
              <button className="btn px-2.5" aria-label={a.archived ? 'Restore' : 'Archive'} onClick={() => up(x => ({ ...x, accounts: x.accounts.map(y => (y.id === a.id ? { ...y, archived: !y.archived } : y)) }))}>
                {a.archived ? <ArchiveRestore size={14} /> : <Archive size={14} />}
              </button>
            </div>
          </div>
        ))}
      </div>
      {selected && (
        <div className="card"><h3 className="mb-1 text-sm font-semibold">{selected.name} · transaction history</h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">{hist.map(t => <TxItem key={t.id} t={t} actions />)}
            {loanRows.map((r, i) => (
              <div key={i} className="flex items-center justify-between py-3 text-sm"><span>{r.date} · {r.text}</span><span className="font-semibold">{r.amt > 0 ? '+' : '−'}{fmt(Math.abs(r.amt), selected.currency)}</span></div>
            ))}
            {!hist.length && !loanRows.length && <p className="py-4 text-sm text-slate-500">No transactions yet.</p>}</div>
        </div>
      )}
      {edit && <AccountForm key={edit === 'new' ? 'new' : edit.id} a={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
    </div>
  );
}
