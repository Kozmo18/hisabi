'use client';
import { ReactNode, useEffect, useRef, useState } from 'react';

export const H = 256;

// Measures its own width and hands fixed pixel sizes to the chart (no ResponsiveContainer).
export function Chart({ children }: { children: (w: number, h: number) => ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setW(Math.floor(el.getBoundingClientRect().width));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return <div ref={ref} className="w-full" style={{ height: H }}>{w > 0 && children(w, H)}</div>;
}

export const Empty = ({ text }: { text: string }) => (
  <p className="grid place-items-center text-sm text-slate-500" style={{ height: H }}>{text}</p>
);
