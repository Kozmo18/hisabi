'use client';
import Link from 'next/link';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useStore } from '@/lib/store';
import { Tx, balance, fmt, iso } from '@/lib/calc';
import { AccIcon } from '@/components/ui';
import TxItem from '@/components/TxItem';

const COL = ['#0d9488', '#2563eb', '#d97706', '#dc2626', '#7c3aed', '#db2777', '#65a30d', '#0891b2', '#ea580c', '#64748b'];
const mk = (x: Date) => iso(x).slice(0, 7);

export default function Dashboard() {
  const { d, conv } = useStore();
  const rep = d.rep;
  const act = d.accounts.filter(a => !a.archived);
  const bal = (a: (typeof act)[number]) => conv(balance(a, d.txs), a.currency);
  const v = (t: Tx) => conv(t.amount, t.currency, t.rate);
  const sum = (type: Tx['type'], m: string) => d.txs.filter(t => t.type === type && t.date.startsWith(m)).reduce((s, t) => s + v(t), 0);
  const now = mk(new Date());
  const total = act.reduce((s, a) => s + bal(a), 0);
  const savings = act.filter(a => a.type === 'savings').reduce((s, a) => s + bal(a), 0);
  const months = Array.from({ length: 6 }, (_, i) => { const x = new Date(); x.setDate(1); x.setMonth(x.getMonth() - (5 - i)); return mk(x); });
  const bars = months.map(m => ({ m, Income: Math.round(sum('income', m)), Expenses: Math.round(sum('expense', m)) }));
  const byCat = d.categories.filter(c => c.kind === 'expense')
    .map(c => ({ name: c.name, value: Math.round(d.txs.filter(t => t.categoryId === c.id && t.date.startsWith(now)).reduce((s, t) => s + v(t), 0)) }))
    .filter(x => x.value > 0);
  const dist = act.map(a => ({ name: a.name, value: Math.max(0, Math.round(bal(a))) })).filter(x => x.value > 0);
  const recent = [...d.txs].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  const tip = (x: unknown) => fmt(Number(x), rep);

  const Stat = ({ label, value, sub }: { label: string; value: number; sub?: string }) => (
    <div className="card"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 text-xl font-semibold">{fmt(value, rep)}</p>{sub && <p className="text-xs text-slate-400">{sub}</p>}</div>
  );
  const Donut = ({ data }: { data: { name: string; value: number }[] }) => data.length ? (
    <ResponsiveContainer width="100%" height="100%">
      <PieChart>
        <Pie data={data} dataKey="value" nameKey="name" innerRadius={50} outerRadius={80}>{data.map((_, i) => <Cell key={i} fill={COL[i % COL.length]} />)}</Pie>
        <Tooltip formatter={tip} /><Legend />
      </PieChart>
    </ResponsiveContainer>
  ) : <p className="grid h-full place-items-center text-sm text-slate-500">No data yet</p>;

  return (
    <div className="space-y-4">
      {!d.rates.length && <Link href="/rates" className="card block text-sm text-amber-600">Set your USD/SDG exchange rate to get correct combined totals.</Link>}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Total balance" value={total} sub="All active accounts" />
        <Stat label="Income" value={sum('income', now)} sub="This month" />
        <Stat label="Expenses" value={sum('expense', now)} sub="This month" />
        <Stat label="Total savings" value={savings} sub="Savings accounts" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {act.map(a => (
          <Link href="/accounts" key={a.id} className="card flex items-center gap-3 hover:border-teal-500">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-teal-50 text-teal-600 dark:bg-teal-950"><AccIcon type={a.type} /></span>
            <div className="min-w-0"><p className="truncate text-sm font-medium">{a.name}</p><p className="text-xs capitalize text-slate-500">{a.type}</p><p className="text-sm font-semibold">{fmt(balance(a, d.txs), a.currency)}</p></div>
          </Link>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card"><h3 className="mb-2 text-sm font-semibold">Income vs expenses · monthly ({rep})</h3>
          <div className="h-64"><ResponsiveContainer width="100%" height="100%"><BarChart data={bars}><CartesianGrid strokeDasharray="3 3" opacity={0.3} /><XAxis dataKey="m" fontSize={11} /><YAxis fontSize={11} width={50} tickFormatter={n => (Math.abs(n) >= 1e6 ? n / 1e6 + 'M' : Math.abs(n) >= 1e3 ? n / 1e3 + 'k' : n)} /><Tooltip formatter={tip} /><Legend /><Bar dataKey="Income" fill="#0d9488" radius={[4, 4, 0, 0]} /><Bar dataKey="Expenses" fill="#dc2626" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div></div>
        <div className="card"><h3 className="mb-2 text-sm font-semibold">Spending by category · this month</h3><div className="h-64"><Donut data={byCat} /></div></div>
        <div className="card"><h3 className="mb-2 text-sm font-semibold">Account balance distribution ({rep})</h3><div className="h-64"><Donut data={dist} /></div></div>
        <div className="card">
          <div className="mb-1 flex items-center justify-between"><h3 className="text-sm font-semibold">Recent transactions</h3><Link href="/transactions" className="text-xs text-teal-600">View all</Link></div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">{recent.map(t => <TxItem key={t.id} t={t} />)}</div>
        </div>
      </div>
    </div>
  );
}
