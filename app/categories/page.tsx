'use client';
import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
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
  const rename = (id: string, n: string) => { if (n.trim()) up(x => ({ ...x, categories: x.categories.map(c => (c.id === id ? { ...c, name: n.trim() } : c)) })); };
  const del = (c: Category) => {
    if (d.txs.some(t => t.categoryId === c.id)) return alert('This category is used by transactions. Rename it instead.');
    up(x => ({ ...x, categories: x.categories.filter(o => o.id !== c.id) }));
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
                <input className="inp" defaultValue={c.name} onBlur={e => rename(c.id, e.target.value)} />
                <button className="btn px-2.5" aria-label="Delete" onClick={() => del(c)}><Trash2 size={16} /></button>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
