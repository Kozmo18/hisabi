import { createClient } from '@supabase/supabase-js';

export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
);

// Receipts are private: open them through a short-lived signed URL.
export async function openReceipt(r: string) {
  const w = window.open('', '_blank');
  if (r.startsWith('data:')) { if (w) w.location.href = r; return; }
  const { data, error } = await supabase.storage.from('receipts').createSignedUrl(r, 120);
  if (error || !data) { w?.close(); alert('Could not open the receipt.'); return; }
  if (w) w.location.href = data.signedUrl;
}
