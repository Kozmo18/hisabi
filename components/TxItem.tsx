'use client';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Paperclip, Pencil, Percent, Trash2 } from 'lucide-react';
import { useStore } from '@/lib/store';
import { openReceipt } from '@/lib/supabase';
import { Tx, fmt } from '@/lib/calc';

export default function TxItem({ t, actions }: { t: Tx; actions?: boolean }) {
  const { d, up, openForm } = useStore();
  const acc = (id?: string) => d.accounts.find(a => a.id === id);
  const cat = d.categories.find(c => c.id === t.categoryId)?.name;
  const to = acc(t.toAccountId);
  const isFee = !!t.feeFor;
  const fee = d.txs.find(x => x.feeFor?.id === t.id);
  const Icon = isFee ? Percent : t.type === 'income' ? ArrowDownLeft : t.type === 'expense' ? ArrowUpRight : ArrowLeftRight;
  const tone = isFee ? 'text-amber-600 bg-amber-50 dark:bg-amber-950'
    : t.type === 'income' ? 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950'
    : t.type === 'expense' ? 'text-rose-600 bg-rose-50 dark:bg-rose-950' : 'text-sky-600 bg-sky-50 dark:bg-sky-950';
  const sub = isFee ? `Transaction fee · ${acc(t.accountId)?.name}`
    : t.type === 'transfer'
      ? `${acc(t.accountId)?.name} → ${to?.name}${t.rate && to && to.currency !== t.currency ? ` @ ${t.rate}` : ''}`
      : `${cat ?? 'No category'} · ${acc(t.accountId)?.name}`;
  const amt = `${t.type === 'income' ? '+' : t.type === 'expense' ? '−' : ''}${fmt(t.amount, t.currency)}${
    t.type === 'transfer' && to && to.currency !== t.currency ? ` → ${fmt(t.toAmount ?? 0, to.currency)}` : ''}`;
  return (
    <div className="flex items-center gap-3 py-3">
      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${tone}`}><Icon size={16} /></span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{t.description}</p>
        <p className="truncate text-xs text-slate-500">{t.date} · {sub}</p>
        {fee && <p className="text-xs text-amber-600">+ fee {fmt(fee.amount, fee.currency)}</p>}
        {t.notes && <p className="truncate text-xs italic text-slate-400">{t.notes}</p>}
      </div>
      <p className="whitespace-nowrap text-right text-sm font-semibold">{amt}</p>
      {actions && (
        <div className="flex gap-1">
          {t.receipt && <button className="btn px-2" aria-label="Open receipt" onClick={() => openReceipt(t.receipt!)}><Paperclip size={14} /></button>}
          {!isFee && <button className="btn px-2" aria-label="Edit" onClick={() => openForm(t)}><Pencil size={14} /></button>}
          <button className="btn px-2" aria-label="Delete" onClick={() => {
            if (confirm(isFee ? 'Delete this fee record?' : 'Delete this transaction and its fee?'))
              up(x => ({ ...x, txs: x.txs.filter(o => o.id !== t.id && o.feeFor?.id !== t.id) }));
          }}><Trash2 size={14} /></button>
        </div>
      )}
    </div>
  );
}
