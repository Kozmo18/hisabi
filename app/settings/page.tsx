'use client';
import { useState } from 'react';
import { LogOut } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useStore } from '@/lib/store';
import { Cur } from '@/lib/calc';
import { Field } from '@/components/ui';

type M = { ok: boolean; text: string } | null;
const Msg = ({ m }: { m: M }) => (m ? <p className={`mt-2 text-sm ${m.ok ? 'text-teal-600' : 'text-rose-600'}`}>{m.text}</p> : null);

export default function Settings() {
  const { d, up, email, name, setName, signOut } = useStore();
  const [n, setN] = useState(name);
  const [nm, setNm] = useState<M>(null);
  const [em, setEm] = useState('');
  const [emm, setEmm] = useState<M>(null);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [pm, setPm] = useState<M>(null);

  const saveName = async () => { const e = await setName(n.trim()); setNm(e ? { ok: false, text: e } : { ok: true, text: 'Name saved.' }); };
  const saveEmail = async () => {
    if (!em.includes('@')) return setEmm({ ok: false, text: 'Enter a valid email address.' });
    const { error } = await supabase.auth.updateUser({ email: em.trim() });
    setEmm(error ? { ok: false, text: error.message } : { ok: true, text: 'Confirmation link sent. Your email changes once you confirm it.' });
  };
  const savePw = async () => {
    if (pw.length < 8) return setPm({ ok: false, text: 'Password must be at least 8 characters.' });
    if (pw !== pw2) return setPm({ ok: false, text: 'Passwords do not match.' });
    const { error } = await supabase.auth.updateUser({ password: pw });
    if (error) return setPm({ ok: false, text: error.message });
    setPw(''); setPw2(''); setPm({ ok: true, text: 'Password updated.' });
  };

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="card">
        <h3 className="mb-3 font-semibold">Profile</h3>
        <p className="mb-3 text-sm text-slate-500">Signed in as {email}</p>
        <Field label="Display name"><input className="inp" value={n} onChange={e => setN(e.target.value)} /></Field>
        <button className="btn-p mt-3" onClick={saveName}>Save name</button><Msg m={nm} />
      </div>
      <div className="card">
        <h3 className="mb-3 font-semibold">Email</h3>
        <Field label="New email address"><input className="inp" type="email" value={em} onChange={e => setEm(e.target.value)} placeholder={email} /></Field>
        <button className="btn-p mt-3" onClick={saveEmail}>Change email</button><Msg m={emm} />
      </div>
      <div className="card" id="password">
        <h3 className="mb-3 font-semibold">Password</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="New password"><input className="inp" type="password" autoComplete="new-password" value={pw} onChange={e => setPw(e.target.value)} /></Field>
          <Field label="Confirm password"><input className="inp" type="password" autoComplete="new-password" value={pw2} onChange={e => setPw2(e.target.value)} /></Field>
        </div>
        <button className="btn-p mt-3" onClick={savePw}>Change password</button><Msg m={pm} />
      </div>
      <div className="card">
        <h3 className="mb-3 font-semibold">Preferences</h3>
        <Field label="Default reporting currency">
          <select className="inp" value={d.rep} onChange={e => up(x => ({ ...x, rep: e.target.value as Cur }))}><option>SDG</option><option>USD</option></select>
        </Field>
      </div>
      <button className="btn w-full" onClick={signOut}><LogOut size={16} />Sign out</button>
    </div>
  );
}
