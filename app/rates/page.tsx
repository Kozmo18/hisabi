'use client';
import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useStore } from '@/lib/store';
import { iso, uid } from '@/lib/calc';
import { Field } from '@/components/ui';

export default function Rates() {
  const { d, up, rate } = useStore();
  const [date, setDate] = useState(iso(new Date()));
  const [val, setVal] = useState('');
  const list = [...d.rates].sort((a, b) => b.date.localeCompare(a.date));
  const add = () => {
    const r = parseFloat(val);
    if (!(r > 0)) return alert('Enter a valid rate.');
    up(x => ({ ...x, rates: [...x.rates, { id: uid(), date, usdSdg: r }] }));
    setVal('');
  };
  return (
    <div className="space-y-4">
      <div className="card">
        <p className="text-xs text-slate-500">Current rate</p>
        <p className="text-2xl font-semibold">1 USD = {new Intl.NumberFormat('en-US').format(rate)} SDG</p>
      </div>
      <div className="card grid gap-3 sm:grid-cols-3 sm:items-end">
        <Field label="USD/SDG rate"><input className="inp" type="number" min="0" step="any" value={val} onChange={e => setVal(e.target.value)} placeholder="e.g. 2650" /></Field>
        <Field label="Effective date"><input className="inp" type="date" value={date} onChange={e => setDate(e.target.value)} /></Field>
        <button className="btn-p" onClick={add}>Save rate</button>
      </div>
      <div className="card divide-y divide-slate-100 dark:divide-slate-800">
        <h3 className="pb-2 text-sm font-semibold">Rate history</h3>
        {list.map(r => (
          <div key={r.id} className="flex items-center justify-between py-2 text-sm">
            <span>{r.date}</span><span className="font-medium">{new Intl.NumberFormat('en-US').format(r.usdSdg)} SDG</span>
            <button className="btn px-2.5" aria-label="Delete rate" disabled={d.rates.length < 2} onClick={() => up(x => ({ ...x, rates: x.rates.filter(o => o.id !== r.id) }))}><Trash2 size={14} /></button>
          </div>
        ))}
      </div>
    </div>
  );
}
