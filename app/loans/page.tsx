'use client';
import { useState } from 'react';
import { ChevronDown, Pencil, Plus, Trash2 } from 'lucide-react';
import { useStore } from '@/lib/store';
import { Account, Cur, Loan, LoanPayment, buildFee, fmt, iso, loanStats, uid } from '@/lib/calc';
import { Field, Modal } from '@/components/ui';

type Dir = Loan['direction'];
const FIELD_NUM = { type: 'number', min: '0', step: 'any', inputMode: 'decimal' as const };

function FeeField({ acc, value, onChange }: { acc?: Account; value: string; onChange: (v: string) => void }) {
  if (!acc) return null;
  if (acc.type === 'cash') return <p className="text-xs text-slate-500">Cash payments have no transaction fee.</p>;
  return <Field label={`Transaction fee (${acc.currency}), optional`}><input className="inp" {...FIELD_NUM} placeholder="0" value={value} onChange={e => onChange(e.target.value)} /></Field>;
}

function LoanForm({ loan, dir, onClose }: { loan?: Loan; dir: Dir; onClose: () => void }) {
  const { d, up, rate } = useStore();
  const existingFee = loan ? d.txs.find(x => x.feeFor?.id === loan.id) : undefined;
  const hasPay = !!loan && d.payments.some(p => p.loanId === loan.id);
  const loanCur = loan ? d.accounts.find(a => a.id === loan.accountId)?.currency : undefined;
  const accs = d.accounts.filter(a => (!a.archived || a.id === loan?.accountId) && (!hasPay || a.currency === loanCur));
  const [f, setF] = useState({
    direction: (loan?.direction ?? dir) as Dir, person: loan?.person ?? '', accountId: loan?.accountId ?? accs[0]?.id ?? '',
    amount: loan ? String(loan.amount) : '', date: loan?.date ?? iso(new Date()), notes: loan?.notes ?? '', fee: existingFee ? String(existingFee.amount) : '',
  });
  const set = (k: string, v: string) => setF(p => ({ ...p, [k]: v }));
  const acc = accs.find(a => a.id === f.accountId);
  const people = Array.from(new Set(d.loans.map(l => l.person)));

  const save = () => {
    const amt = parseFloat(f.amount);
    if (!f.person.trim() || !(amt > 0) || !acc) return alert('Enter the person, an amount above 0 and an account.');
    const fee = f.fee.trim() === '' ? 0 : parseFloat(f.fee);
    if (Number.isNaN(fee) || fee < 0) return alert('Enter a valid fee.');
    if (loan && amt < loanStats(loan, d.payments).repaid) return alert('The amount cannot be less than what was already repaid.');
    const l: Loan = { id: loan?.id ?? uid(), direction: f.direction, person: f.person.trim(), accountId: acc.id, amount: amt, date: f.date, notes: f.notes.trim() || undefined };
    const feeTx = buildFee({ amount: fee, acc, cat: d.categories.find(c => c.system), date: f.date, rate, existing: existingFee, parent: { type: 'loan', id: l.id }, desc: `${l.direction === 'lent' ? 'Loan to' : 'Loan from'} ${l.person}` });
    if (fee > 0 && acc.type !== 'cash' && !feeTx) return alert('Fee category not found. Reload the app.');
    up(x => ({ ...x, loans: loan ? x.loans.map(o => (o.id === l.id ? l : o)) : [l, ...x.loans],
      txs: [...(feeTx ? [feeTx] : []), ...x.txs.filter(o => o.id !== existingFee?.id)] }));
    onClose();
  };

  return (
    <Modal title={loan ? 'Edit loan' : 'New loan'} onClose={onClose}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Type">
          <select className="inp" disabled={hasPay} value={f.direction} onChange={e => set('direction', e.target.value)}>
            <option value="lent">I lent money (someone owes me)</option>
            <option value="borrowed">I borrowed money (I owe someone)</option>
          </select>
        </Field>
        <Field label={f.direction === 'lent' ? 'Person who borrowed' : 'Person who lent to me'}>
          <input className="inp" list="people" value={f.person} onChange={e => set('person', e.target.value)} />
          <datalist id="people">{people.map(p => <option key={p} value={p} />)}</datalist>
        </Field>
        <Field label={f.direction === 'lent' ? 'Paid from account' : 'Received into account'}>
          <select className="inp" value={f.accountId} onChange={e => set('accountId', e.target.value)}>
            {accs.map(a => <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>)}
          </select>
        </Field>
        <Field label={`Amount${acc ? ` (${acc.currency})` : ''}`}><input className="inp" {...FIELD_NUM} value={f.amount} onChange={e => set('amount', e.target.value)} /></Field>
        <Field label="Date"><input className="inp" type="date" value={f.date} onChange={e => set('date', e.target.value)} /></Field>
        <FeeField acc={acc} value={f.fee} onChange={v => set('fee', v)} />
      </div>
      <div className="mt-3"><Field label="Notes (optional)"><textarea className="inp" rows={2} value={f.notes} onChange={e => set('notes', e.target.value)} /></Field></div>
      <div className="mt-5 flex justify-end gap-2"><button className="btn" onClick={onClose}>Cancel</button><button className="btn-p" onClick={save}>Save</button></div>
    </Modal>
  );
}

function PayForm({ loan, onClose }: { loan: Loan; onClose: () => void }) {
  const { d, up, rate } = useStore();
  const loanCur = d.accounts.find(a => a.id === loan.accountId)?.currency;
  const { outstanding } = loanStats(loan, d.payments);
  const accs = d.accounts.filter(a => !a.archived && a.currency === loanCur);
  const [f, setF] = useState({ amount: String(outstanding), accountId: accs.find(a => a.id === loan.accountId)?.id ?? accs[0]?.id ?? '', date: iso(new Date()), notes: '', fee: '' });
  const set = (k: string, v: string) => setF(p => ({ ...p, [k]: v }));
  const acc = accs.find(a => a.id === f.accountId);

  const save = () => {
    const amt = parseFloat(f.amount);
    if (!(amt > 0) || !acc) return alert('Enter an amount above 0 and an account.');
    if (amt > outstanding + 0.001) return alert(`The repayment cannot be more than the outstanding ${fmt(outstanding, acc.currency)}.`);
    const fee = f.fee.trim() === '' ? 0 : parseFloat(f.fee);
    if (Number.isNaN(fee) || fee < 0) return alert('Enter a valid fee.');
    const p: LoanPayment = { id: uid(), loanId: loan.id, accountId: acc.id, direction: loan.direction, amount: amt, date: f.date, notes: f.notes.trim() || undefined };
    const feeTx = buildFee({ amount: fee, acc, cat: d.categories.find(c => c.system), date: f.date, rate, parent: { type: 'loan_payment', id: p.id }, desc: `Repayment ${loan.direction === 'lent' ? 'from' : 'to'} ${loan.person}` });
    if (fee > 0 && acc.type !== 'cash' && !feeTx) return alert('Fee category not found. Reload the app.');
    up(x => ({ ...x, payments: [p, ...x.payments], txs: feeTx ? [feeTx, ...x.txs] : x.txs }));
    onClose();
  };

  return (
    <Modal title={`Repayment · ${loan.person}`} onClose={onClose}>
      <p className="mb-3 text-sm text-slate-500">Outstanding: {fmt(outstanding, (loanCur ?? 'SDG') as Cur)}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Amount"><input className="inp" {...FIELD_NUM} value={f.amount} onChange={e => set('amount', e.target.value)} /></Field>
        <Field label="Date"><input className="inp" type="date" value={f.date} onChange={e => set('date', e.target.value)} /></Field>
        <Field label={loan.direction === 'lent' ? 'Received into account' : 'Paid from account'}>
          <select className="inp" value={f.accountId} onChange={e => set('accountId', e.target.value)}>
            {accs.map(a => <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>)}
          </select>
        </Field>
        <FeeField acc={acc} value={f.fee} onChange={v => set('fee', v)} />
      </div>
      <div className="mt-3"><Field label="Notes (optional)"><textarea className="inp" rows={2} value={f.notes} onChange={e => set('notes', e.target.value)} /></Field></div>
      <div className="mt-5 flex justify-end gap-2"><button className="btn" onClick={onClose}>Cancel</button><button className="btn-p" onClick={save}>Record repayment</button></div>
    </Modal>
  );
}

export default function Loans() {
  const { d, up, conv } = useStore();
  const [dir, setDir] = useState<Dir>('lent');
  const [edit, setEdit] = useState<Loan | 'new' | null>(null);
  const [pay, setPay] = useState<Loan | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const cur = (id: string) => (d.accounts.find(a => a.id === id)?.currency ?? 'SDG') as Cur;
  const rows = d.loans.map(l => ({ l, c: cur(l.accountId), ...loanStats(l, d.payments) }));
  const sum = (k: Dir, f: 'amount' | 'outstanding') => rows.filter(r => r.l.direction === k).reduce((s, r) => s + conv(f === 'amount' ? r.l.amount : r.outstanding, r.c), 0);
  const shown = rows.filter(r => r.l.direction === dir).sort((a, b) => b.l.date.localeCompare(a.l.date));
  const people: Record<string, { person: string; amts: Record<string, number> }> = {};
  for (const r of shown) {
    if (r.outstanding <= 0) continue;
    const k = r.l.person.toLowerCase();
    if (!people[k]) people[k] = { person: r.l.person, amts: {} };
    people[k].amts[r.c] = (people[k].amts[r.c] ?? 0) + r.outstanding;
  }

  const delLoan = (l: Loan) => {
    const ps = d.payments.filter(p => p.loanId === l.id);
    if (!confirm(`Delete this loan${ps.length ? ` and its ${ps.length} repayment(s)` : ''}? Account balances will be adjusted.`)) return;
    const ids = new Set([l.id, ...ps.map(p => p.id)]);
    up(x => ({ ...x, loans: x.loans.filter(o => o.id !== l.id), payments: x.payments.filter(p => p.loanId !== l.id), txs: x.txs.filter(t => !(t.feeFor && ids.has(t.feeFor.id))) }));
  };
  const delPay = (p: LoanPayment) => {
    if (!confirm('Delete this repayment?')) return;
    up(x => ({ ...x, payments: x.payments.filter(o => o.id !== p.id), txs: x.txs.filter(t => t.feeFor?.id !== p.id) }));
  };
  const Stat = ({ label, v, sub }: { label: string; v: number; sub: string }) => (
    <div className="card"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 text-xl font-semibold">{fmt(v, d.rep)}</p><p className="text-xs text-slate-400">{sub}</p></div>
  );

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Owed to me" v={sum('lent', 'outstanding')} sub="Outstanding loans I gave" />
        <Stat label="Total lent" v={sum('lent', 'amount')} sub="All loans I gave" />
        <Stat label="I owe" v={sum('borrowed', 'outstanding')} sub="Outstanding money I borrowed" />
        <Stat label="Total borrowed" v={sum('borrowed', 'amount')} sub="All money I borrowed" />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800 sm:w-80">
          {(['lent', 'borrowed'] as const).map(k => (
            <button key={k} onClick={() => setDir(k)} className={`rounded-lg py-2 text-sm font-medium ${dir === k ? 'bg-white shadow dark:bg-slate-900' : ''}`}>{k === 'lent' ? 'Money I lent' : 'Money I borrowed'}</button>
          ))}
        </div>
        <button className="btn-p" onClick={() => setEdit('new')}><Plus size={16} />New loan</button>
      </div>

      {Object.keys(people).length > 0 && (
        <div className="card">
          <h3 className="mb-2 text-sm font-semibold">{dir === 'lent' ? 'Who owes me' : 'Who I owe'}</h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {Object.values(people).map(p => (
              <div key={p.person} className="flex items-center justify-between py-2 text-sm">
                <span>{p.person}</span>
                <span className="font-medium">{Object.entries(p.amts).map(([c, v]) => fmt(v, c as Cur)).join(' + ')}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {shown.length === 0 && <div className="card text-sm text-slate-500">{dir === 'lent' ? 'No loans yet. Money you lend is tracked here as owed to you, not as an expense.' : 'No borrowed money recorded.'}</div>}
      {shown.map(({ l, c, repaid, outstanding }) => {
        const ps = d.payments.filter(p => p.loanId === l.id).sort((a, b) => b.date.localeCompare(a.date));
        const fee = d.txs.find(x => x.feeFor?.id === l.id);
        return (
          <div key={l.id} className="card">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate font-medium">{l.person}</p>
                <p className="text-xs text-slate-500">{l.date} · {d.accounts.find(a => a.id === l.accountId)?.name}{fee ? ` · fee ${fmt(fee.amount, fee.currency)}` : ''}</p>
                {l.notes && <p className="text-xs italic text-slate-400">{l.notes}</p>}
              </div>
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${outstanding <= 0 ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950' : 'bg-amber-50 text-amber-700 dark:bg-amber-950'}`}>{outstanding <= 0 ? 'Settled' : 'Open'}</span>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-sm">
              <div><p className="text-xs text-slate-500">Amount</p><p className="font-semibold">{fmt(l.amount, c)}</p></div>
              <div><p className="text-xs text-slate-500">Repaid</p><p className="font-semibold">{fmt(repaid, c)}</p></div>
              <div><p className="text-xs text-slate-500">Outstanding</p><p className="font-semibold">{fmt(outstanding, c)}</p></div>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className="h-full bg-teal-600" style={{ width: `${Math.min(100, (repaid / l.amount) * 100)}%` }} /></div>
            <div className="mt-3 flex flex-wrap gap-2">
              {outstanding > 0 && <button className="btn-p" onClick={() => setPay(l)}>Record repayment</button>}
              <button className="btn" onClick={() => setOpen(open === l.id ? null : l.id)}><ChevronDown size={14} />Repayments ({ps.length})</button>
              <button className="btn px-2.5" aria-label="Edit" onClick={() => setEdit(l)}><Pencil size={14} /></button>
              <button className="btn px-2.5" aria-label="Delete" onClick={() => delLoan(l)}><Trash2 size={14} /></button>
            </div>
            {open === l.id && (
              <div className="mt-3 divide-y divide-slate-100 border-t border-slate-100 dark:divide-slate-800 dark:border-slate-800">
                {ps.length === 0 && <p className="py-3 text-sm text-slate-500">No repayments yet.</p>}
                {ps.map(p => (
                  <div key={p.id} className="flex items-center justify-between py-2 text-sm">
                    <span>{p.date} · {d.accounts.find(a => a.id === p.accountId)?.name}{p.notes ? ` · ${p.notes}` : ''}</span>
                    <span className="flex items-center gap-2 font-medium">{fmt(p.amount, c)}<button className="btn px-2" aria-label="Delete repayment" onClick={() => delPay(p)}><Trash2 size={12} /></button></span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
      {edit && <LoanForm key={edit === 'new' ? 'new' : edit.id} loan={edit === 'new' ? undefined : edit} dir={dir} onClose={() => setEdit(null)} />}
      {pay && <PayForm key={pay.id} loan={pay} onClose={() => setPay(null)} />}
    </div>
  );
}
