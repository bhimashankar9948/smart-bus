import { FormEvent, useCallback, useEffect, useState } from 'react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Card, errText, useToast } from './common';

interface Ticket { id: string; kind: string; subject: string; message: string; status: string; reply: string; repliedAt: string | null; createdAt: string }

const STATUS_STYLE: Record<string, string> = {
  OPEN: 'bg-amber-100 text-amber-900',
  ANSWERED: 'bg-emerald-50 text-emerald-900',
  CLOSED: 'bg-slate-200 text-slate-700',
};

export default function Support({ onLogin }: { onLogin: () => void }) {
  const { user } = useAuth();
  const toast = useToast();
  const [kind, setKind] = useState('QUERY');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    if (!user) return;
    api<{ tickets: Ticket[] }>('/tickets').then((r) => setTickets(r.tickets)).catch(() => {});
  }, [user]);
  useEffect(() => {
    load();
    const t = setInterval(load, 20000);
    return () => clearInterval(t);
  }, [load]);

  async function send(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api('/tickets', { method: 'POST', body: { kind, subject, message } });
      toast('Sent. The owner will reply here.');
      setSubject('');
      setMessage('');
      load();
    } catch (x) {
      toast(errText(x), 'error');
    } finally {
      setBusy(false);
    }
  }

  if (!user) {
    return (
      <Card title="Questions and complaints">
        <p className="text-sm text-slate-600">Log in to send a question or complaint to the owner and see the reply here.</p>
        <button className="mt-3 rounded bg-blue-600 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-blue-700" onClick={onLogin}>Log in</button>
      </Card>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Send a question or complaint">
        <form onSubmit={send} className="space-y-2 text-sm">
          <div className="flex gap-2">
            {[['QUERY', '❓ Question'], ['COMPLAINT', '⚠️ Complaint']].map(([k, label]) => (
              <button type="button" key={k} onClick={() => setKind(k)} className={`rounded-full border px-3 py-1 transition ${kind === k ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-300 hover:bg-slate-100'}`}>{label}</button>
            ))}
          </div>
          <input className="w-full rounded border border-slate-300 px-2 py-1.5" placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} minLength={3} maxLength={100} required />
          <textarea className="h-32 w-full rounded border border-slate-300 px-2 py-1.5" placeholder="Tell us what happened or what you want to know. Mention the bus number and time if you can." value={message} onChange={(e) => setMessage(e.target.value)} minLength={10} maxLength={2000} required />
          <button disabled={busy} className="w-full rounded bg-blue-600 px-3 py-2 font-medium text-white transition hover:bg-blue-700 active:scale-[0.99] disabled:opacity-60">{busy ? 'Sending…' : 'Send to the owner'}</button>
          <p className="text-xs text-slate-500">Only you and the owner can see your messages.</p>
        </form>
      </Card>

      <Card title="My messages">
        <ul className="space-y-3 text-sm">
          {tickets.map((t) => (
            <li key={t.id} className="rounded border border-slate-200 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <b>{t.subject}</b>
                <span className={`rounded px-2 py-0.5 text-xs ${STATUS_STYLE[t.status] ?? ''}`}>{t.status === 'OPEN' ? 'Waiting for reply' : t.status === 'ANSWERED' ? 'Answered' : 'Closed'}</span>
              </div>
              <div className="text-xs text-slate-500">{t.kind === 'COMPLAINT' ? 'Complaint' : 'Question'} · {new Date(t.createdAt).toLocaleString()}</div>
              <p className="mt-1 whitespace-pre-wrap">{t.message}</p>
              {t.reply && (
                <div className="mt-2 rounded bg-emerald-50 p-2 text-emerald-900">
                  <div className="text-xs font-semibold">Owner reply{t.repliedAt && ` · ${new Date(t.repliedAt).toLocaleString()}`}</div>
                  <p className="whitespace-pre-wrap">{t.reply}</p>
                </div>
              )}
            </li>
          ))}
          {tickets.length === 0 && <li className="text-slate-500">You have not sent any messages yet.</li>}
        </ul>
      </Card>
    </div>
  );
}
