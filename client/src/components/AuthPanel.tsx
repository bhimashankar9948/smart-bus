import { FormEvent, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { errText } from './common';

export default function AuthPanel({ onDone }: { onDone: () => void }) {
  const { login, register } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const [caps, setCaps] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      if (mode === 'login') await login(email.trim(), password);
      else await register(name.trim(), email.trim(), password);
      onDone();
    } catch (x) {
      setErr(errText(x));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fade-in mx-auto max-w-sm rounded-xl border border-slate-200 bg-white p-5 shadow-md">
      <h2 className="mb-1 text-lg font-semibold">{mode === 'login' ? 'Log in' : 'Create a student account'}</h2>
      <p className="mb-3 text-xs text-slate-500">Student login for everyone. Command Center access is reserved for the owner.</p>
      <form onSubmit={submit} className="space-y-3">
        {mode === 'register' && (
          <input className="w-full rounded border border-slate-300 px-3 py-2" placeholder="Full name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} />
        )}
        <input className="w-full rounded border border-slate-300 px-3 py-2" type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
        <div>
          <div className="relative">
            <input
              className="w-full rounded border border-slate-300 px-3 py-2 pr-16"
              type={show ? 'text' : 'password'}
              placeholder="Password (8+ characters)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyUp={(e) => setCaps(e.getModifierState('CapsLock'))}
              required
              minLength={mode === 'register' ? 8 : 1}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
            />
            <button type="button" onClick={() => setShow((v) => !v)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded px-2 py-1 text-xs text-blue-700 transition hover:bg-slate-100" aria-label={show ? 'Hide password' : 'Show password'}>
              {show ? 'Hide' : 'Show'}
            </button>
          </div>
          {caps && <p className="mt-1 text-xs text-amber-900">⚠️ Caps Lock is on</p>}
        </div>
        {err && <p className="text-sm text-red-700" role="alert">{err}</p>}
        <button disabled={busy} className="w-full rounded bg-blue-600 px-3 py-2 font-medium text-white transition hover:bg-blue-700 active:scale-[0.99] disabled:opacity-60">{busy ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Create account'}</button>
      </form>
      <button className="mt-3 text-sm text-blue-700 underline" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
        {mode === 'login' ? 'New here? Create a student account' : 'Have an account? Log in'}
      </button>
      {mode === 'login' && (
        <div className="mt-4 border-t pt-3 text-xs text-slate-600">
          <div className="mb-1 font-medium">Try the demo student</div>
          <button type="button" className="rounded border px-2 py-1 transition hover:bg-slate-100" onClick={() => { setEmail('student@jntuk.edu.in'); setPassword('Transit@123'); }}>
            Fill in student@jntuk.edu.in
          </button>
        </div>
      )}
    </div>
  );
}
