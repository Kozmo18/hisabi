import './globals.css';
import type { ReactNode } from 'react';
import { Provider } from '@/lib/store';
import Shell from '@/components/Shell';

export const metadata = {
  title: 'Hisabi – حسابي',
  appleWebApp: { capable: true, title: 'Hisabi', statusBarStyle: 'default' as const },
};
export const viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#0f172a' },
  ],
};
export default function Root({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body><Provider><Shell>{children}</Shell></Provider></body>
    </html>
  );
}
