import type { PriceItem, PricePoint } from './calc';

export interface IndexRow { month: string; value: number; coverage: number; total: number }

// Weighted price-relative index. Base = first month with prices (= 100).
// Only active items priced in both the base month and the month count; weights are re-normalised.
export function computeIndex(items: PriceItem[], prices: PricePoint[]): IndexRow[] {
  const act = items.filter(i => i.active);
  const map = new Map(prices.map(p => [p.itemId + '|' + p.month, p.price]));
  const months = Array.from(new Set(prices.filter(p => act.some(i => i.id === p.itemId)).map(p => p.month))).sort();
  if (!months.length) return [];
  const base = months[0];
  return months
    .map(m => {
      let num = 0, den = 0, n = 0;
      for (const it of act) {
        const b = map.get(it.id + '|' + base), p = map.get(it.id + '|' + m);
        if (b && p) { num += it.weight * (p / b); den += it.weight; n++; }
      }
      return { month: m, value: den ? (100 * num) / den : NaN, coverage: n, total: act.length };
    })
    .filter(r => Number.isFinite(r.value));
}

export const monthLabel = (m: string) =>
  new Date(m + 'T00:00:00').toLocaleDateString('en-GB', { month: 'short', year: '2-digit' });
