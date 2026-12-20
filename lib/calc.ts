export type Cur = 'SDG' | 'USD';
export interface Account { id: string; name: string; type: 'cash' | 'bank' | 'savings' | 'other'; currency: Cur; opening: number; archived?: boolean }
export interface Category { id: string; name: string; kind: 'income' | 'expense' }
export interface Tx { id: string; type: 'income' | 'expense' | 'transfer'; date: string; amount: number; currency: Cur; accountId: string; toAccountId?: string; toAmount?: number; rate?: number; categoryId?: string; description: string; receipt?: string }
export interface Rate { id: string; date: string; usdSdg: number }
export interface Data { accounts: Account[]; categories: Category[]; txs: Tx[]; rates: Rate[]; rep: Cur }

export const uid = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 3) | 8).toString(16); });
const p = (n: number) => String(n).padStart(2, '0');
export const iso = (d: Date) => `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
const ago = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return iso(d); };

export const fmt = (n: number, c: Cur) =>
  `${new Intl.NumberFormat('en-US', { maximumFractionDigits: c === 'USD' ? 2 : 0 }).format(n)} ${c}`;

// 1 USD = rate SDG. Latest rate whose effective date is today or earlier.
export const latestRate = (r: Rate[]) => {
  const ok = r.filter(x => x.date <= iso(new Date()));
  return [...(ok.length ? ok : r)].sort((a, b) => b.date.localeCompare(a.date))[0]?.usdSdg ?? 1;
};
export const convert = (a: number, from: Cur, to: Cur, rate: number) =>
  from === to ? a : from === 'USD' ? a * rate : a / rate;

// Balance always stays in the account's own currency.
export const balance = (a: Account, txs: Tx[]) =>
  txs.reduce((s, t) => {
    if (t.type === 'transfer') {
      if (t.accountId === a.id) s -= t.amount;
      if (t.toAccountId === a.id) s += t.toAmount ?? t.amount;
      return s;
    }
    if (t.accountId !== a.id) return s;
    return t.type === 'income' ? s + t.amount : s - t.amount;
  }, a.opening);

const exp = ['Food', 'Transportation', 'Shopping', 'Bills', 'Family Support', 'Healthcare', 'Education', 'Entertainment', 'Personal Care', 'Other'];
const inc = ['Salary', 'Additional Income', 'Gifts', 'Business Income', 'Refunds', 'Other Income'];
const slug = (n: string) => n.toLowerCase().replace(/[^a-z]+/g, '-');

export function seed(): Data {
  const accounts: Account[] = [
    { id: 'a1', name: 'Cash Wallet', type: 'cash', currency: 'SDG', opening: 500000 },
    { id: 'a2', name: 'Bank Account', type: 'bank', currency: 'SDG', opening: 2500000 },
    { id: 'a3', name: 'USD Cash', type: 'cash', currency: 'USD', opening: 300 },
    { id: 'a4', name: 'USD Savings', type: 'savings', currency: 'USD', opening: 1000 },
  ];
  const categories: Category[] = [
    ...exp.map(n => ({ id: 'e-' + slug(n), name: n, kind: 'expense' as const })),
    ...inc.map(n => ({ id: 'i-' + slug(n), name: n, kind: 'income' as const })),
  ];
  const rows: [Tx['type'], number, number, string, string, string][] = [
    ['income', 3, 1800000, 'a2', 'i-salary', 'Monthly salary'],
    ['expense', 1, 45000, 'a1', 'e-food', 'Groceries'],
    ['expense', 2, 20000, 'a1', 'e-transportation', 'Fuel and rides'],
    ['expense', 5, 120000, 'a2', 'e-bills', 'Electricity and internet'],
    ['expense', 7, 300000, 'a2', 'e-family-support', 'Family support'],
    ['expense', 9, 85000, 'a1', 'e-shopping', 'Clothes'],
    ['expense', 12, 40000, 'a2', 'e-healthcare', 'Pharmacy'],
    ['expense', 14, 30000, 'a1', 'e-entertainment', 'Cinema'],
    ['income', 10, 150, 'a3', 'i-business-income', 'Freelance payment'],
    ['expense', 4, 30, 'a3', 'e-shopping', 'Online order'],
    ['income', 33, 1800000, 'a2', 'i-salary', 'Monthly salary'],
    ['expense', 36, 110000, 'a2', 'e-bills', 'Bills'],
    ['expense', 40, 280000, 'a2', 'e-family-support', 'Family support'],
    ['expense', 44, 60000, 'a1', 'e-food', 'Groceries'],
    ['income', 63, 1800000, 'a2', 'i-salary', 'Monthly salary'],
    ['expense', 66, 100000, 'a2', 'e-bills', 'Bills'],
    ['expense', 70, 250000, 'a2', 'e-family-support', 'Family support'],
    ['expense', 75, 55000, 'a1', 'e-food', 'Groceries'],
    ['income', 93, 1800000, 'a2', 'i-salary', 'Monthly salary'],
    ['expense', 97, 95000, 'a2', 'e-bills', 'Bills'],
  ];
  const txs: Tx[] = rows.map(([type, d, amount, accountId, categoryId, description]) => ({
    id: uid(), type, date: ago(d), amount, currency: accounts.find(a => a.id === accountId)!.currency,
    accountId, categoryId, description, rate: 2600,
  }));
  txs.push({ id: uid(), type: 'transfer', date: ago(6), amount: 100, currency: 'USD', accountId: 'a3', toAccountId: 'a1', toAmount: 260000, rate: 2600, description: 'Exchange to SDG wallet' });
  const rates: Rate[] = [{ id: uid(), date: ago(120), usdSdg: 2300 }, { id: uid(), date: ago(30), usdSdg: 2450 }, { id: uid(), date: ago(0), usdSdg: 2600 }];
  return { accounts, categories, txs, rates, rep: 'SDG' };
}
