'use client';
import { ReactNode, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, Tooltip, XAxis, YAxis } from 'recharts';
import { useStore } from '@/lib/store';
import { Cur, Tx, balance, fmt, iso, loanStats } from '@/lib/calc';
import { AccIcon } from '@/components/ui';
import TxItem from '@/components/TxItem';
import { Chart, Empty } from '@/components/Chart';
import AllIndexesChart from '@/components/AllIndexesChart';

const COL = ['#0d9488', '#2563eb', '#d97706', '#dc2626', '#7c3aed', '#db2777', '#65a30d', '#0891b2', '#ea580c', '#64748b'];
const H = 256;
const mk = (x: Date) => iso(x).slice(0, 7);
const fin = (x: number) => (Number.isFinite(x) ? x : 0);


function Stat({ label, value, sub, rep }: { label: string; value: number; sub?: string; rep: Cur }) {
  return (
    <div className="card"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 text-xl font-semibold">{fmt(value, rep)}</p>{sub && <p className="text-xs text-slate-400">{sub}</p>}</div>
  );
}

function Donut({ data, rep }: { data: { name: string; value: number }[]; rep: Cur }) {
  if (!data.length) return <Empty text="No data to show yet" />;
  return (
    <Chart>{(w, h) => (
      <PieChart width={w} height={h}>
        <Pie data={data} dataKey="value" nameKey="name" cx="50%" cy="45%" innerRadius={50} outerRadius={80} isAnimationActive={false}>
          {data.map((_, i) => <Cell key={i} fill={COL[i % COL.length]} />)}
        </Pie>
        <Tooltip formatter={(x: unknown) => fmt(Number(x), rep)} />
        <Legend />
      </PieChart>
    )}</Chart>
  );
}

export default function Dashboard() {
  const { d, conv } = useStore();
  const rep = d.rep;
  const act = d.accounts.filter(a => !a.archived);
  const bal = (a: (typeof act)[number]) => fin(conv(balance(a, d), a.currency));
  const v = (t: Tx) => fin(conv(t.amount, t.currency, t.rate));
  const sum = (type: Tx['type'], m: string) => d.txs.filter(t => t.type === type && t.date.startsWith(m)).reduce((s, t) => s + v(t), 0);
  const now = mk(new Date());
  const total = act.reduce((s, a) => s + bal(a), 0);
  const savings = act.filter(a => a.type === 'savings').reduce((s, a) => s + bal(a), 0);
  const months = Array.from({ length: 6 }, (_, i) => { const x = new Date(); x.setDate(1); x.setMonth(x.getMonth() - (5 - i)); return mk(x); });
  const bars = months.map(m => ({ m, Income: Math.round(sum('income', m)), Expenses: Math.round(sum('expense', m)) }));
  const hasBars = bars.some(b => b.Income || b.Expenses);
  const byCat = d.categories.filter(c => c.kind === 'expense')
    .map(c => ({ name: c.name, value: Math.round(d.txs.filter(t => t.categoryId === c.id && t.type === 'expense' && t.date.startsWith(now)).reduce((s, t) => s + v(t), 0)) }))
    .filter(x => x.value > 0);
  const dist = act.map(a => ({ name: a.name, value: Math.max(0, Math.round(bal(a))) })).filter(x => x.value > 0);
  const lstat = d.loans.map(l => ({ l, ...loanStats(l, d.payments), c: (d.accounts.find(a => a.id === l.accountId)?.currency ?? 'SDG') as Cur }));
  const owed = lstat.filter(r => r.l.direction === 'lent').reduce((s, r) => s + fin(conv(r.outstanding, r.c)), 0);
  const owe = lstat.filter(r => r.l.direction === 'borrowed').reduce((s, r) => s + fin(conv(r.outstanding, r.c)), 0);
  const recent = [...d.txs].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);

  return (
    <div className="space-y-4">
      {!d.rates.length && <Link href="/rates" className="card block text-sm text-amber-600">Set your USD/SDG exchange rate to get correct combined totals.</Link>}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat rep={rep} label="Total balance" value={total} sub="All active accounts" />
        <Stat rep={rep} label="Income" value={sum('income', now)} sub="This month" />
        <Stat rep={rep} label="Expenses" value={sum('expense', now)} sub="This month" />
        <Stat rep={rep} label="Total savings" value={savings} sub="Savings accounts" />
      </div>
      {d.loans.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Stat rep={rep} label="Owed to me" value={owed} sub="Outstanding loans I gave" />
          <Stat rep={rep} label="I owe" value={owe} sub="Outstanding money I borrowed" />
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {act.map(a => (
          <Link href="/accounts" key={a.id} className="card flex items-center gap-3 hover:border-teal-500">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-teal-50 text-teal-600 dark:bg-teal-950"><AccIcon type={a.type} /></span>
            <div className="min-w-0"><p className="truncate text-sm font-medium">{a.name}</p><p className="text-xs capitalize text-slate-500">{a.type}</p><p className="text-sm font-semibold">{fmt(balance(a, d), a.currency)}</p></div>
          </Link>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card min-w-0">
          <h3 className="mb-2 text-sm font-semibold">Income vs expenses · monthly ({rep})</h3>
          {hasBars ? (
            <Chart>{(w, h) => (
              <BarChart width={w} height={h} data={bars}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                <XAxis dataKey="m" fontSize={11} />
                <YAxis fontSize={11} width={50} tickFormatter={n => (Math.abs(n) >= 1e6 ? n / 1e6 + 'M' : Math.abs(n) >= 1e3 ? n / 1e3 + 'k' : String(n))} />
                <Tooltip formatter={(x: unknown) => fmt(Number(x), rep)} />
                <Legend />
                <Bar dataKey="Income" fill="#0d9488" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="Expenses" fill="#dc2626" radius={[4, 4, 0, 0]} isAnimationActive={false} />
              </BarChart>
            )}</Chart>
          ) : <Empty text="No income or expenses in the last 6 months" />}
        </div>
        <div className="card min-w-0"><h3 className="mb-2 text-sm font-semibold">Spending by category · this month</h3><Donut data={byCat} rep={rep} /></div>
        <div className="card min-w-0 lg:col-span-2">
          <div className="mb-2 flex items-center justify-between"><h3 className="text-sm font-semibold">Price indexes and exchange rate</h3><Link href="/indexes" className="text-xs text-teal-600">Open</Link></div>
          <AllIndexesChart />
        </div>
        <div className="card min-w-0"><h3 className="mb-2 text-sm font-semibold">Account balance distribution ({rep})</h3><Donut data={dist} rep={rep} /></div>
        <div className="card min-w-0">
          <div className="mb-1 flex items-center justify-between"><h3 className="text-sm font-semibold">Recent transactions</h3><Link href="/transactions" className="text-xs text-teal-600">View all</Link></div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">{recent.map(t => <TxItem key={t.id} t={t} />)}</div>
        </div>
      </div>
    </div>
  );
}
