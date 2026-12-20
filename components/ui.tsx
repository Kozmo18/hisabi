import type { ReactNode } from 'react';
import { Banknote, Landmark, PiggyBank, Wallet, X } from 'lucide-react';
import type { Account } from '@/lib/calc';

export function AccIcon({ type, size = 18 }: { type: Account['type']; size?: number }) {
  const I = type === 'cash' ? Banknote : type === 'bank' ? Landmark : type === 'savings' ? PiggyBank : Wallet;
  return <I size={size} />;
}
export const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="block"><span className="lbl">{label}</span>{children}</label>
);
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 md:items-center" onClick={onClose}>
      <div className="max-h-[92vh] w-full max-w-lg overflow-auto rounded-t-2xl bg-white p-5 dark:bg-slate-900 md:rounded-2xl" onClick={e => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-semibold">{title}</h2>
          <button onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}
