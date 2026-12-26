'use client';
import { useState } from 'react';
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, Tooltip, XAxis, YAxis } from 'recharts';
import { useStore } from '@/lib/store';
import { computeIndex, monthLabel } from '@/lib/indexes';
import { Chart, Empty } from './Chart';

const SERIES = [
  { kind: 'food' as const, name: 'Food Price Index', color: '#0d9488' },
  { kind: 'transport' as const, name: 'Transport Index', color: '#d97706' },
];
const RATE = 'USD/SDG rate';
const RATE_COLOR = '#7c3aed';

// Price indexes and the exchange rate on one chart.
// "Index" mode rebases the rate to 100 in the first month so all lines are comparable;
// "Actual" mode plots the real rate on a right-hand axis.
export default function AllIndexesChart() {
  const { d } = useStore();
  const [mode, setMode] = useState<'index' | 'actual'>('index');
  const series = SERIES.map(s => ({ ...s, rows: computeIndex(d.items.filter(i => i.kind === s.kind), d.prices) })).filter(s => s.rows.length);
  const idxMonths = Array.from(new Set(series.flatMap(s => s.rows.map(r => r.month)))).sort();
  const months = idxMonths.length ? idxMonths : Array.from(new Set(d.rates.map(r => r.date.slice(0, 7) + '-01'))).sort();
  if (!months.length) return <Empty text="Enter monthly prices or exchange rates to see the chart" />;

  // Rate in force at the end of each month.
  const rates = [...d.rates].sort((a, b) => b.date.localeCompare(a.date));
  const rateAt = (m: string) => rates.find(r => r.date <= m.slice(0, 7) + '-31')?.usdSdg;
  const baseRate = months.map(rateAt).find(x => x != null);
  const data = months.map(m => {
    const o: Record<string, string | number | null> = { m: monthLabel(m) };
    for (const s of series) { const r = s.rows.find(x => x.month === m); o[s.name] = r ? +r.value.toFixed(1) : null; }
    const rt = rateAt(m);
    o[RATE] = rt == null ? null : mode === 'index' ? +((rt / baseRate!) * 100).toFixed(1) : rt;
    return o;
  });

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-xs text-slate-400">
          {mode === 'index' ? 'Everything starts at 100 in its first month.' : 'Left axis: indexes (100 = base). Right axis: SDG per 1 USD.'}
        </p>
        <div className="flex shrink-0 gap-1 rounded-lg bg-slate-100 p-0.5 text-xs dark:bg-slate-800">
          {([['index', 'Rate as index'], ['actual', 'Actual rate']] as const).map(([k, l]) => (
            <button key={k} onClick={() => setMode(k)} className={`rounded-md px-2 py-1 ${mode === k ? 'bg-white shadow dark:bg-slate-900' : ''}`}>{l}</button>
          ))}
        </div>
      </div>
      <Chart>{(w, h) => (
        <LineChart width={w} height={h} data={data}>
          <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
          <XAxis dataKey="m" fontSize={11} />
          <YAxis yAxisId="l" fontSize={11} width={40} domain={['auto', 'auto']} />
          {mode === 'actual' && (
            <YAxis yAxisId="r" orientation="right" fontSize={11} width={50} domain={['auto', 'auto']}
              tickFormatter={n => (n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(n))} />
          )}
          <Tooltip />
          <Legend />
          <ReferenceLine yAxisId="l" y={100} stroke="#94a3b8" strokeDasharray="4 4" />
          {series.map(s => (
            <Line key={s.kind} yAxisId="l" type="monotone" dataKey={s.name} stroke={s.color} strokeWidth={2.5} dot={{ r: 4 }} connectNulls isAnimationActive={false} />
          ))}
          <Line yAxisId={mode === 'actual' ? 'r' : 'l'} type="monotone" dataKey={RATE} stroke={RATE_COLOR} strokeWidth={2.5} strokeDasharray="6 3" dot={{ r: 3 }} connectNulls isAnimationActive={false} />
        </LineChart>
      )}</Chart>
    </div>
  );
}
