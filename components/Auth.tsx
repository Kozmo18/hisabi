'use client';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { supabase } from '@/lib/supabase';

type Mode = 'in' | 'up' | 'reset';
export default function Auth() {
  const [mode, setMode] = useState<Mode>('in');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [name, setName] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    const t = localStorage.getItem('hisabi.theme');
    document.documentElement.classList.toggle('dark', t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches);
  }, []);
  const go = (m: Mode) => { setMode(m); setMsg(null); };

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setMsg(null);
    if (mode === 'in') {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: pw });
      if (error) setMsg({ ok: false, text: error.message });
    } else if (mode === 'up') {
      if (pw.length < 8) setMsg({ ok: false, text: 'Password must be at least 8 characters.' });
      else {
        const { data, error } = await supabase.auth.signUp({ email: email.trim(), password: pw, options: { data: { display_name: name.trim() || null } } });
        if (error) setMsg({ ok: false, text: error.message });
        else if (!data.session) setMsg({ ok: true, text: 'Check your email to confirm your account, then sign in.' });
      }
    } else {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin });
      setMsg(error ? { ok: false, text: error.message } : { ok: true, text: 'Password reset link sent. Check your email.' });
    }
    setBusy(false);
  };

  return (
    <div className="grid min-h-screen place-items-center p-4">
      <form onSubmit={submit} className="card w-full max-w-sm space-y-4 p-6">
        <div className="text-center">
          <img src="/logo.svg" alt="Hisabi حسابي" className="mx-auto h-14 w-auto dark:hidden" /><img src="/logo-light.svg" alt="Hisabi حسابي" className="hidden mx-auto h-14 w-auto dark:block" />
          <p className="mt-1 text-sm text-slate-500">{mode === 'in' ? 'Sign in to your account' : mode === 'up' ? 'Create your account' : 'Reset your password'}</p>
        </div>
        {mode === 'up' && <div><label className="lbl">Name</label><input className="inp" value={name} onChange={e => setName(e.target.value)} autoComplete="name" /></div>}
        <div><label className="lbl">Email</label><input className="inp" type="email" required value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" /></div>
        {mode !== 'reset' && (
          <div>
            <label className="lbl">Password</label>
            <div className="relative">
              <input className="inp pr-10" type={show ? 'text' : 'password'} required value={pw} onChange={e => setPw(e.target.value)} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} />
              <button type="button" className="absolute right-2 top-2.5 text-slate-400" onClick={() => setShow(!show)} aria-label="Show password">{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>
            </div>
          </div>
        )}
        {msg && <p className={`text-sm ${msg.ok ? 'text-teal-600' : 'text-rose-600'}`}>{msg.text}</p>}
        <button className="btn-p w-full" disabled={busy}>{busy ? 'Please wait…' : mode === 'in' ? 'Sign in' : mode === 'up' ? 'Create account' : 'Send reset link'}</button>
        <div className="flex justify-between text-xs text-teal-600">
          {mode === 'in' ? <><button type="button" onClick={() => go('reset')}>Forgot password?</button><button type="button" onClick={() => go('up')}>Create account</button></>
            : <button type="button" onClick={() => go('in')}>Back to sign in</button>}
        </div>
      </form>
    </div>
  );
}
