'use client';
import { ReactNode, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowLeftRight, Coins, HandCoins, LayoutDashboard, LogOut, Menu, Moon, Plus, Send, Settings, Sun, Tags, TrendingUp, Wallet } from 'lucide-react';
import { useStore } from '@/lib/store';
import { Cur } from '@/lib/calc';
import TxForm from './TxForm';

const NAV = [
  { href: '/', label: 'Dashboard', short: 'Home', Icon: LayoutDashboard, main: true },
  { href: '/transactions', label: 'Transactions', short: 'Activity', Icon: ArrowLeftRight, main: true },
  { href: '/accounts', label: 'Accounts', short: 'Accounts', Icon: Wallet, main: true },
  { href: '/loans', label: 'Loans & Debts', short: 'Loans', Icon: HandCoins, main: true },
  { href: '/transfers', label: 'Transfers', short: 'Transfers', Icon: Send, main: false },
  { href: '/categories', label: 'Categories', short: 'Categories', Icon: Tags, main: false },
  { href: '/rates', label: 'Exchange Rates', short: 'Rates', Icon: Coins, main: false },
  { href: '/indexes', label: 'Price Indexes', short: 'Indexes', Icon: TrendingUp, main: false },
  { href: '/settings', label: 'Settings', short: 'Settings', Icon: Settings, main: false },
];

export default function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { d, up, form, openForm, email, name, signOut } = useStore();
  const [dark, setDark] = useState(false);
  const [more, setMore] = useState(false);
  useEffect(() => {
    const t = localStorage.getItem('hisabi.theme');
    setDark(t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches);
  }, []);
  useEffect(() => { document.documentElement.classList.toggle('dark', dark); }, [dark]);
  useEffect(() => { setMore(false); }, [path]);
  const toggle = () => { const n = !dark; setDark(n); localStorage.setItem('hisabi.theme', n ? 'dark' : 'light'); };
  const on = (h: string) => (h === '/' ? path === '/' : path.startsWith(h));
  const title = NAV.find(n => on(n.href))?.label ?? 'Hisabi';
  const moreActive = NAV.some(n => !n.main && on(n.href));
  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 md:flex">
        <div className="mb-6 px-2"><img src="/logo.svg" alt="Hisabi حسابي" className="h-10 w-auto dark:hidden" /><img src="/logo-light.svg" alt="Hisabi حسابي" className="hidden h-10 w-auto dark:block" /></div>
        <nav className="space-y-1 overflow-y-auto">
          {NAV.map(({ href, label, Icon }) => (
            <Link key={href} href={href} className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium ${on(href) ? 'bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-300' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'}`}>
              <Icon size={18} />{label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto border-t border-slate-200 pt-3 dark:border-slate-800">
          <p className="truncate text-sm font-medium">{name || email}</p>
          {name && <p className="truncate text-xs text-slate-500">{email}</p>}
          <button className="btn mt-2 w-full" onClick={signOut}><LogOut size={14} />Sign out</button>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90">
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-lg font-semibold">{title}</h1>
            <p className="hidden text-xs text-slate-500 sm:block">{new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
          </div>
          <select className="inp w-auto py-1.5" value={d.rep} onChange={e => up(x => ({ ...x, rep: e.target.value as Cur }))} aria-label="Reporting currency">
            <option>SDG</option><option>USD</option>
          </select>
          <button className="btn px-2.5" onClick={toggle} aria-label="Toggle theme">{dark ? <Sun size={16} /> : <Moon size={16} />}</button>
          <button className="btn-p" onClick={() => openForm()}><Plus size={16} /><span>Add</span></button>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 p-4 pb-24 md:p-6 md:pb-6">{children}</main>
      </div>
      {more && <div className="fixed inset-0 z-30 md:hidden" onClick={() => setMore(false)} />}
      {more && (
        <div className="fixed inset-x-0 bottom-14 z-40 grid grid-cols-3 gap-2 rounded-t-2xl border-t border-slate-200 bg-white p-4 shadow-lg dark:border-slate-800 dark:bg-slate-900 md:hidden">
          {NAV.filter(n => !n.main).map(({ href, short, Icon }) => (
            <Link key={href} href={href} className={`flex flex-col items-center gap-1 rounded-xl py-3 text-xs ${on(href) ? 'bg-teal-50 text-teal-700 dark:bg-teal-950' : 'text-slate-600 dark:text-slate-300'}`}>
              <Icon size={20} />{short}
            </Link>
          ))}
          <button onClick={signOut} className="flex flex-col items-center gap-1 rounded-xl py-3 text-xs text-slate-600 dark:text-slate-300"><LogOut size={20} />Sign out</button>
        </div>
      )}
      <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 md:hidden">
        {NAV.filter(n => n.main).map(({ href, short, Icon }) => (
          <Link key={href} href={href} className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] ${on(href) ? 'text-teal-600' : 'text-slate-500'}`}>
            <Icon size={20} />{short}
          </Link>
        ))}
        <button onClick={() => setMore(!more)} className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] ${more || moreActive ? 'text-teal-600' : 'text-slate-500'}`}>
          <Menu size={20} />More
        </button>
      </nav>
      {form && <TxForm key={form.tx?.id ?? 'new'} />}
    </div>
  );
}
