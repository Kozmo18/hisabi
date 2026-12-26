'use client';
import { useState } from 'react';
import { CartesianGrid, Line, LineChart, Tooltip, XAxis, YAxis } from 'recharts';
import { Eye, EyeOff, Plus, Trash2 } from 'lucide-react';
import { useStore } from '@/lib/store';
import { PriceItem, fmt, iso, uid } from '@/lib/calc';
import { computeIndex, monthLabel } from '@/lib/indexes';
import { Chart, Empty } from '@/components/Chart';
import AllIndexesChart from '@/components/AllIndexesChart';

type Kind = PriceItem['kind'];
const TITLE: Record<Kind, string> = { food: 'Food Price Index', transport: 'Transport Index' };
const sign = (n: number) => `${n > 0 ? '+' : ''}${n.toFixed(1)}%`;
const tone = (n: number) => (n > 0 ? 'text-rose-600' : n < 0 ? 'text-emerald-600' : 'text-slate-500');
const prevOf = (m: string) => { const x = new Date(m + 'T00:00:00'); x.setMonth(x.getMonth() - 1); return iso(x).slice(0, 7) + '-01'; };

function PriceForm({ items, month }: { items: PriceItem[]; month: string }) {
  const { d, up } = useStore();
  const price = (id: string, m: string) => d.prices.find(p => p.itemId === id && p.month === m)?.price;
  const [draft, setDraft] = useState<Record<string, string>>(() => Object.fromEntries(items.map(i => [i.id, String(price(i.id, month) ?? '')])));
  const [saved, setSaved] = useState(false);
  const prev = prevOf(month);

  const save = () => {
    if (items.some(i => { const r = draft[i.id]?.trim(); return r && !(parseFloat(r) > 0); })) return alert('Prices must be numbers above 0.');
    up(x => {
      let prices = x.prices;
      for (const it of items) {
        const raw = draft[it.id]?.trim() ?? '';
        const val = raw === '' ? null : parseFloat(raw);
        const cur = prices.find(p => p.itemId === it.id && p.month === month);
        if (val === null) { if (cur) prices = prices.filter(p => p !== cur); }
        else if (cur) { if (cur.price !== val) prices = prices.map(p => (p === cur ? { ...p, price: val } : p)); }
        else prices = [...prices, { id: uid(), itemId: it.id, month, price: val }];
      }
      return { ...x, prices };
    });
    setSaved(true);
  };

  return (
    <div>
      <div className="divide-y divide-slate-100 dark:divide-slate-800">
        {items.map(i => {
          const p = price(i.id, prev);
          return (
            <div key={i.id} className="flex items-center gap-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{i.name} <span className="text-xs font-normal text-slate-500">/ {i.unit}</span></p>
                <p className="text-xs text-slate-400">{p ? `Last month: ${fmt(p, 'SDG')}` : 'No price last month'}</p>
              </div>
              <input className="inp w-32 text-right" type="number" min="0" step="any" inputMode="decimal" placeholder="SDG"
                value={draft[i.id] ?? ''} onChange={e => { setSaved(false); setDraft({ ...draft, [i.id]: e.target.value }); }} />
            </div>
          );
        })}
      </div>
      <div className="mt-3 flex items-center gap-3">
        <button className="btn-p" onClick={save}>Save prices</button>
        {saved && <span className="text-sm text-teal-600">Saved</span>}
      </div>
    </div>
  );
}

function ManageItems({ kind, items }: { kind: Kind; items: PriceItem[] }) {
  const { up } = useStore();
  const [n, setN] = useState('');
  const [u, setU] = useState('');
  const [w, setW] = useState('5');
  const total = items.filter(i => i.active).reduce((s, i) => s + i.weight, 0) || 1;
  const patch = (id: string, p: Partial<PriceItem>) => up(x => ({ ...x, items: x.items.map(i => (i.id === id ? { ...i, ...p } : i)) }));
  const add = () => {
    const wt = parseFloat(w);
    if (!n.trim() || !u.trim() || !(wt > 0)) return alert('Enter a name, a unit and a weight above 0.');
    if (items.some(i => i.name.toLowerCase() === n.trim().toLowerCase())) return alert('This item already exists.');
    up(x => ({ ...x, items: [...x.items, { id: uid(), kind, name: n.trim(), unit: u.trim(), weight: wt, active: true, sort: Math.max(0, ...items.map(i => i.sort)) + 1 }] }));
    setN(''); setU('');
  };
  const del = (i: PriceItem) => {
    if (confirm(`Delete ${i.name} and all its prices?`)) up(x => ({ ...x, items: x.items.filter(o => o.id !== i.id), prices: x.prices.filter(p => p.itemId !== i.id) }));
  };
  return (
    <details className="card">
      <summary className="cursor-pointer text-sm font-semibold">Manage items and weights</summary>
      <p className="mt-2 text-xs text-slate-500">An item&apos;s share is its weight divided by the total. Hidden items are left out of the index.</p>
      <div className="mt-3 space-y-2">
        <div className="grid grid-cols-12 gap-2 text-xs text-slate-500"><span className="col-span-5">Name</span><span className="col-span-2">Unit</span><span className="col-span-2">Weight</span><span className="col-span-1">Share</span></div>
        {items.map(i => (
          <div key={i.id} className={`grid grid-cols-12 items-center gap-2 ${i.active ? '' : 'opacity-50'}`}>
            <input className="inp col-span-5 px-2" defaultValue={i.name} onBlur={e => e.target.value.trim() && patch(i.id, { name: e.target.value.trim() })} />
            <input className="inp col-span-2 px-2" defaultValue={i.unit} onBlur={e => e.target.value.trim() && patch(i.id, { unit: e.target.value.trim() })} />
            <input className="inp col-span-2 px-2" type="number" min="0" step="any" defaultValue={i.weight} onBlur={e => { const v = parseFloat(e.target.value); if (v > 0) patch(i.id, { weight: v }); }} />
            <span className="col-span-1 text-xs text-slate-500">{i.active ? Math.round((100 * i.weight) / total) + '%' : '–'}</span>
            <button className="btn col-span-1 px-0" aria-label={i.active ? 'Hide' : 'Show'} onClick={() => patch(i.id, { active: !i.active })}>{i.active ? <Eye size={14} /> : <EyeOff size={14} />}</button>
            <button className="btn col-span-1 px-0" aria-label="Delete" onClick={() => del(i)}><Trash2 size={14} /></button>
          </div>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-12 gap-2">
        <input className="inp col-span-5 px-2" placeholder="New item" value={n} onChange={e => setN(e.target.value)} />
        <input className="inp col-span-3 px-2" placeholder="Unit" value={u} onChange={e => setU(e.target.value)} />
        <input className="inp col-span-2 px-2" type="number" min="0" step="any" value={w} onChange={e => setW(e.target.value)} />
        <button className="btn-p col-span-2 px-0" aria-label="Add item" onClick={add}><Plus size={16} /></button>
      </div>
    </details>
  );
}

export default function Indexes() {
  const { d } = useStore();
  const [kind, setKind] = useState<Kind>('food');
  const [month, setMonth] = useState(iso(new Date()).slice(0, 7) + '-01');
  const items = d.items.filter(i => i.kind === kind).sort((a, b) => a.sort - b.sort);
  const rows = computeIndex(items, d.prices);
  const last = rows[rows.length - 1], prev = rows[rows.length - 2];
  const mom = last && prev ? (last.value / prev.value) * 100 - 100 : null;
  const since = last ? last.value - 100 : null;
  const price = (id: string, m?: string) => (m ? d.prices.find(p => p.itemId === id && p.month === m)?.price : undefined);
  const latest = last ? items.filter(i => i.active && price(i.id, last.month)) : [];

  return (
    <div className="space-y-4">
      <div className="card min-w-0">
        <h3 className="mb-2 text-sm font-semibold">Indexes and exchange rate over time</h3>
        <AllIndexesChart />
      </div>
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800 sm:w-96">
        {(['food', 'transport'] as const).map(k => (
          <button key={k} onClick={() => setKind(k)} className={`rounded-lg py-2 text-sm font-medium ${kind === k ? 'bg-white shadow dark:bg-slate-900' : ''}`}>{TITLE[k]}</button>
        ))}
      </div>

      {last ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="card"><p className="text-xs text-slate-500">{TITLE[kind]} · {monthLabel(last.month)}</p><p className="mt-1 text-3xl font-semibold">{last.value.toFixed(1)}</p><p className="text-xs text-slate-400">Base {monthLabel(rows[0].month)} = 100</p></div>
            <div className="card"><p className="text-xs text-slate-500">Change vs previous month</p><p className={`mt-1 text-xl font-semibold ${mom == null ? '' : tone(mom)}`}>{mom == null ? '–' : sign(mom)}</p></div>
            <div className="card"><p className="text-xs text-slate-500">Change since base</p><p className={`mt-1 text-xl font-semibold ${tone(since!)}`}>{sign(since!)}</p></div>
            <div className="card"><p className="text-xs text-slate-500">Items in this month&apos;s index</p><p className="mt-1 text-xl font-semibold">{last.coverage} / {last.total}</p></div>
          </div>
          {last.coverage < last.total && <p className="text-xs text-amber-600">Items without a price in {monthLabel(rows[0].month)} (the base month) or in {monthLabel(last.month)} are left out.</p>}
          <div className="card min-w-0">
            <h3 className="mb-2 text-sm font-semibold">{TITLE[kind]} over time</h3>
            {rows.length > 1 ? (
              <Chart>{(w, h) => (
                <LineChart width={w} height={h} data={rows.map(r => ({ m: monthLabel(r.month), Index: +r.value.toFixed(1) }))}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                  <XAxis dataKey="m" fontSize={11} />
                  <YAxis fontSize={11} width={40} domain={['auto', 'auto']} />
                  <Tooltip />
                  <Line type="monotone" dataKey="Index" stroke="#0d9488" strokeWidth={2.5} dot={{ r: 4 }} isAnimationActive={false} />
                </LineChart>
              )}</Chart>
            ) : <Empty text="Enter prices for another month to see the trend" />}
          </div>
          <div className="card">
            <h3 className="mb-1 text-sm font-semibold">Prices · {monthLabel(last.month)}</h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {latest.map(i => {
                const p = price(i.id, last.month)!, q = price(i.id, prev?.month);
                const ch = q ? (p / q) * 100 - 100 : null;
                return (
                  <div key={i.id} className="flex items-center justify-between py-2 text-sm">
                    <span>{i.name} <span className="text-xs text-slate-500">/ {i.unit}</span></span>
                    <span className="font-medium">{fmt(p, 'SDG')} {ch != null && <span className={`ml-2 text-xs ${tone(ch)}`}>{sign(ch)}</span>}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      ) : (
        <div className="card text-sm text-slate-500">No prices yet. Enter this month&apos;s prices below. The first month you enter becomes the base (index = 100), and every later month is compared with it. Enter a price for every item in the first month so each one counts.</div>
      )}

      <div className="card">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">Enter prices (SDG)</h3>
          <input className="inp w-auto" type="month" value={month.slice(0, 7)} onChange={e => e.target.value && setMonth(e.target.value + '-01')} aria-label="Month" />
        </div>
        <PriceForm key={kind + month + items.length} items={items.filter(i => i.active)} month={month} />
      </div>
      <ManageItems kind={kind} items={items} />
    </div>
  );
}
