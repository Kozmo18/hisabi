'use client';
import { useState } from 'react';
import { Lock, Plus, Trash2 } from 'lucide-react';
import { useStore } from '@/lib/store';
import { Category, uid } from '@/lib/calc';

export default function Categories() {
  const { d, up } = useStore();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<Category['kind']>('expense');
  const add = () => {
    const n = name.trim();
    if (!n) return;
    if (d.categories.some(c => c.kind === kind && c.name.toLowerCase() === n.toLowerCase())) return alert('Category already exists.');
    up(x => ({ ...x, categories: [...x.categories, { id: uid(), name: n, kind }] }));
    setName('');
  };
  const rename = (c: Category, n: string) => {
    const v = n.trim();
    if (!v || v === c.name) return;
    if (d.categories.some(o => o.id !== c.id && o.kind === c.kind && o.name.toLowerCase() === v.toLowerCase())) return alert('Category already exists.');
    up(x => ({ ...x, categories: x.categories.map(o => (o.id === c.id ? { ...o, name: v } : o)) }));
  };
  const del = (c: Category) => {
    if (c.system) return alert('The Transaction Fees category is built in and cannot be deleted.');
    const n = d.txs.filter(t => t.categoryId === c.id).length;
    if (!confirm(n ? `Delete "${c.name}"? ${n} transaction(s) will become uncategorized.` : `Delete "${c.name}"?`)) return;
    up(x => ({ ...x, categories: x.categories.filter(o => o.id !== c.id), txs: x.txs.map(t => (t.categoryId === c.id ? { ...t, categoryId: undefined } : t)) }));
  };
  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap gap-2">
        <select className="inp w-auto" value={kind} onChange={e => setKind(e.target.value as Category['kind'])}><option value="expense">Expense</option><option value="income">Income</option></select>
        <input className="inp min-w-0 flex-1" placeholder="New category name" value={name} onChange={e => setName(e.target.value)} onKeyDown={e => e.key === 'Enter' && add()} />
        <button className="btn-p" onClick={add}><Plus size={16} />Add</button>
      </div>
      {(['expense', 'income'] as const).map(k => (
        <div key={k} className="card">
          <h3 className="mb-3 font-semibold capitalize">{k} categories</h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {d.categories.filter(c => c.kind === k).map(c => (
              <div key={c.id} className="flex gap-2">
                <input className="inp" defaultValue={c.name} disabled={c.system} onBlur={e => rename(c, e.target.value)} />
                {c.system
                  ? <span className="btn px-2.5 text-slate-400" title="Built in: used for transaction fees"><Lock size={16} /></span>
                  : <button className="btn px-2.5" aria-label="Delete" onClick={() => del(c)}><Trash2 size={16} /></button>}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
