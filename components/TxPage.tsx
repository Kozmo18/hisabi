'use client';
import { useState } from 'react';
import { Filter, Plus } from 'lucide-react';
import { useStore } from '@/lib/store';
import { Tx } from '@/lib/calc';
import TxItem from './TxItem';

export default function TxPage({ fixed }: { fixed?: Tx['type'] }) {
  const { d, openForm } = useStore();
  const [q, setQ] = useState({ s: '', type: fixed ?? '', acc: '', cat: '', cur: '', from: '', to: '' });
  const [show, setShow] = useState(false);
  const set = (k: string, v: string) => setQ(p => ({ ...p, [k]: v }));
  const list = d.txs
    .filter(t => (!q.type || t.type === q.type) && (!q.acc || t.accountId === q.acc || t.toAccountId === q.acc)
      && (!q.cat || t.categoryId === q.cat) && (!q.cur || t.currency === q.cur)
      && (!q.from || t.date >= q.from) && (!q.to || t.date <= q.to)
      && (!q.s || t.description.toLowerCase().includes(q.s.toLowerCase())))
    .sort((a, b) => b.date.localeCompare(a.date));
  return (
    <div className="space-y-4">
      <div className="card space-y-3">
        <div className="flex gap-2">
          <input className="inp" placeholder="Search description…" value={q.s} onChange={e => set('s', e.target.value)} />
          <button className="btn md:hidden" onClick={() => setShow(!show)} aria-label="Filters"><Filter size={16} /></button>
          <button className="btn-p" onClick={() => openForm(undefined, fixed)}><Plus size={16} />{fixed === 'transfer' ? 'New transfer' : 'Add'}</button>
        </div>
        <div className={`${show ? 'grid' : 'hidden'} grid-cols-2 gap-2 md:grid md:grid-cols-6`}>
          {!fixed && (
            <select className="inp" value={q.type} onChange={e => set('type', e.target.value)}>
              <option value="">All types</option><option value="income">Income</option><option value="expense">Expense</option><option value="transfer">Transfer</option>
            </select>
          )}
          <select className="inp" value={q.acc} onChange={e => set('acc', e.target.value)}>
            <option value="">All accounts</option>{d.accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          {!fixed && (
            <select className="inp" value={q.cat} onChange={e => set('cat', e.target.value)}>
              <option value="">All categories</option>{d.categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          )}
          <select className="inp" value={q.cur} onChange={e => set('cur', e.target.value)}>
            <option value="">All currencies</option><option>SDG</option><option>USD</option>
          </select>
          <input className="inp" type="date" value={q.from} onChange={e => set('from', e.target.value)} aria-label="From date" />
          <input className="inp" type="date" value={q.to} onChange={e => set('to', e.target.value)} aria-label="To date" />
        </div>
      </div>
      <div className="card divide-y divide-slate-100 dark:divide-slate-800">
        {list.length ? list.map(t => <TxItem key={t.id} t={t} actions />) : <p className="py-6 text-center text-sm text-slate-500">No transactions match.</p>}
      </div>
    </div>
  );
}
