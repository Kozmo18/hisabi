export type Cur = 'SDG' | 'USD';
export interface Account { id: string; name: string; type: 'cash' | 'bank' | 'savings' | 'other'; currency: Cur; opening: number; archived?: boolean }
export interface Category { id: string; name: string; kind: 'income' | 'expense'; system?: boolean }
export type FeeParent = 'income' | 'expense' | 'transfer' | 'loan' | 'loan_payment';
export interface Tx { notes?: string; feeFor?: { type: FeeParent; id: string }; id: string; type: 'income' | 'expense' | 'transfer'; date: string; amount: number; currency: Cur; accountId: string; toAccountId?: string; toAmount?: number; rate?: number; categoryId?: string; description: string; receipt?: string }
export interface Rate { id: string; date: string; usdSdg: number }
export interface PriceItem { id: string; kind: 'food' | 'transport'; name: string; unit: string; weight: number; active: boolean; sort: number }
export interface PricePoint { id: string; itemId: string; month: string; price: number }
export interface Loan { id: string; direction: 'lent' | 'borrowed'; person: string; accountId: string; amount: number; date: string; notes?: string }
export interface LoanPayment { id: string; loanId: string; accountId: string; direction: 'lent' | 'borrowed'; amount: number; date: string; notes?: string }
export interface Data { accounts: Account[]; categories: Category[]; txs: Tx[]; rates: Rate[]; items: PriceItem[]; prices: PricePoint[]; loans: Loan[]; payments: LoanPayment[]; rep: Cur }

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

// Balance always stays in the account's own currency. Includes loans (lent = money out, borrowed = money in) and repayments.
export const balance = (a: Account, d: Pick<Data, 'txs' | 'loans' | 'payments'>) => {
  let s = a.opening;
  for (const t of d.txs) {
    if (t.type === 'transfer') {
      if (t.accountId === a.id) s -= t.amount;
      if (t.toAccountId === a.id) s += t.toAmount ?? t.amount;
    } else if (t.accountId === a.id) s += t.type === 'income' ? t.amount : -t.amount;
  }
  for (const l of d.loans) if (l.accountId === a.id) s += l.direction === 'lent' ? -l.amount : l.amount;
  for (const p of d.payments) if (p.accountId === a.id) s += p.direction === 'lent' ? p.amount : -p.amount;
  return s;
};

export const loanStats = (l: Loan, payments: LoanPayment[]) => {
  const repaid = Math.round(payments.filter(p => p.loanId === l.id).reduce((s, p) => s + p.amount, 0) * 100) / 100;
  return { repaid, outstanding: Math.round((l.amount - repaid) * 100) / 100 };
};

// A transaction fee is its own expense record, linked to its parent and filed under the system fee category.
// No fee on cash accounts.
export function buildFee(a: { amount: number; acc?: Account; cat?: Category; date: string; rate: number; existing?: Tx; parent: { type: FeeParent; id: string }; desc: string }): Tx | undefined {
  if (!(a.amount > 0) || !a.acc || a.acc.type === 'cash' || !a.cat) return undefined;
  return { id: a.existing?.id ?? uid(), type: 'expense', date: a.date, amount: a.amount, currency: a.acc.currency, accountId: a.acc.id, categoryId: a.cat.id, rate: a.existing?.rate ?? a.rate, description: `Fee: ${a.desc}`, feeFor: a.parent };
}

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
  return { accounts, categories, txs, rates, items: [], prices: [], loans: [], payments: [], rep: 'SDG' };
}
