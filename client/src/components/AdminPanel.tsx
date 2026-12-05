import { FormEvent, useCallback, useEffect, useState } from 'react';
import { api, Bus } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Card, errText, useToast } from './common';

interface Analytics { busesTracked: number; avgOccupancyPct: number; crowdedBuses: number; pendingReviews: number; openIncidents: number; openTickets: number }
interface Ticket { id: string; kind: string; subject: string; message: string; status: string; reply: string; repliedAt: string | null; createdAt: string; user: { name: string; email: string } }
interface PendingReview { id: string; bus: { plate: string }; cleanliness: number; seats: number; fansAc: number; windows: number; lighting: number; comment: string }
interface AdminBus { id: string; plate: string; active: boolean; hasAC: boolean; routeId: string }
interface Log { id: string; actorEmail: string; action: string; entity: string; detail: string; createdAt: string }
interface Incident { id: string; plate: string; type: string; description: string; tier: string; createdAt: string }
interface AdminRoute { id: string; code: string; name: string; active: boolean; stops: { id: string; name: string }[] }

export default function AdminPanel() {
  const { user } = useAuth();
  const toast = useToast();
  const isAdmin = user?.role === 'ADMIN';
  const [stats, setStats] = useState<Analytics | null>(null);
  const [fleet, setFleet] = useState<Bus[]>([]);
  const [reviews, setReviews] = useState<PendingReview[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [buses, setBuses] = useState<AdminBus[]>([]);
  const [routes, setRoutes] = useState<AdminRoute[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [ticketFilter, setTicketFilter] = useState<'OPEN' | 'ALL'>('OPEN');
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [logs, setLogs] = useState<Log[]>([]);
  const [plate, setPlate] = useState('');
  const [busRoute, setBusRoute] = useState('');
  const [rCode, setRCode] = useState('');
  const [rName, setRName] = useState('');
  const [rStops, setRStops] = useState('');

  const load = useCallback(async () => {
    try {
      const [a, f, r, i, l, rt, tk] = await Promise.all([
        api<Analytics>('/admin/analytics'), api<{ buses: Bus[] }>('/admin/fleet'),
        api<{ reviews: PendingReview[] }>('/admin/reviews'), api<{ incidents: Incident[] }>('/admin/incidents'),
        api<{ logs: Log[] }>('/admin/audit'), api<{ routes: AdminRoute[] }>('/admin/routes'),
        api<{ tickets: Ticket[] }>('/admin/tickets'),
      ]);
      setStats(a); setFleet(f.buses); setReviews(r.reviews); setIncidents(i.incidents); setLogs(l.logs); setRoutes(rt.routes); setTickets(tk.tickets);
      setBusRoute((cur) => cur || rt.routes[0]?.id || '');
      if (isAdmin) setBuses((await api<{ buses: AdminBus[] }>('/admin/buses')).buses);
    } catch (e) { toast(errText(e), 'error'); }
  }, [isAdmin, toast]);

  useEffect(() => { void load(); const t = setInterval(() => void load(), 10000); return () => clearInterval(t); }, [load]);

  const act = async (fn: () => Promise<unknown>, ok?: string) => {
    try { await fn(); if (ok) toast(ok); await load(); } catch (e) { toast(errText(e), 'error'); }
  };

  async function move(route: AdminRoute, index: number, dir: -1 | 1) {
    const ids = route.stops.map((s) => s.id);
    const j = index + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[index], ids[j]] = [ids[j], ids[index]];
    await act(() => api(`/admin/routes/${route.id}/stops/reorder`, { method: 'PATCH', body: { stopIds: ids } }), 'Stop order saved.');
  }

  async function sendReply(t: Ticket) {
    const reply = (drafts[t.id] ?? '').trim();
    if (reply.length < 2) { toast('Write a reply first.', 'error'); return; }
    await act(async () => {
      await api(`/admin/tickets/${t.id}/reply`, { method: 'POST', body: { reply } });
      setDrafts((d) => ({ ...d, [t.id]: '' }));
    }, 'Reply sent. The student will see it in their Help tab.');
  }

  const shownTickets = ticketFilter === 'OPEN' ? tickets.filter((t) => t.status === 'OPEN') : tickets;

  function createRoute(e: FormEvent) {
    e.preventDefault();
    const stops = rStops.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
      const [name, lat, lng] = l.split(',').map((x) => x.trim());
      return { name, lat: Number(lat), lng: Number(lng) };
    });
    void act(async () => {
      await api('/admin/routes', { method: 'POST', body: { code: rCode, name: rName, stops } });
      setRCode(''); setRName(''); setRStops('');
    }, 'Route created. Add a bus to it below.');
  }

  if (!isAdmin) {
    return <Card title="Command Center"><p className="text-sm text-slate-600">The Command Center is only for the owner account. Log in with the owner login to manage buses, routes and reviews.</p></Card>;
  }

  return (
    <div className="space-y-4">
      {stats && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
          {([['New messages', stats.openTickets], ['Buses tracked', stats.busesTracked], ['Avg occupancy', `${stats.avgOccupancyPct}%`], ['Crowded buses', stats.crowdedBuses], ['Reviews to moderate', stats.pendingReviews], ['Open incidents', stats.openIncidents]] as const).map(([k, v]) => (
            <div key={k} className="fade-in rounded-xl border border-slate-200 bg-white p-3 text-center shadow-sm"><div className="text-2xl font-bold">{v}</div><div className="text-xs text-slate-500">{k}</div></div>
          ))}
        </div>
      )}

      <Card
        title={`Inbox: questions and complaints (${tickets.filter((t) => t.status === 'OPEN').length} new)`}
        right={
          <span className="flex gap-1 text-xs">
            {(['OPEN', 'ALL'] as const).map((f) => (
              <button key={f} onClick={() => setTicketFilter(f)} className={`rounded-full border px-3 py-1 transition ${ticketFilter === f ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-300 hover:bg-slate-100'}`}>{f === 'OPEN' ? 'New' : 'All'}</button>
            ))}
          </span>
        }
      >
        <ul className="space-y-3 text-sm">
          {shownTickets.map((t) => (
            <li key={t.id} className="rounded border border-slate-200 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span><b>{t.subject}</b> <span className={`ml-1 rounded px-1.5 text-xs ${t.kind === 'COMPLAINT' ? 'bg-red-100 text-red-800' : 'bg-sky-100 text-sky-800'}`}>{t.kind === 'COMPLAINT' ? 'Complaint' : 'Question'}</span></span>
                <span className="text-xs text-slate-500">{t.user.name} · {t.user.email} · {new Date(t.createdAt).toLocaleString()}</span>
              </div>
              <p className="mt-1 whitespace-pre-wrap">{t.message}</p>
              {t.reply && <div className="mt-2 rounded bg-emerald-50 p-2 text-emerald-900"><div className="text-xs font-semibold">Your reply</div><p className="whitespace-pre-wrap">{t.reply}</p></div>}
              <textarea className="mt-2 h-16 w-full rounded border border-slate-300 px-2 py-1" placeholder={t.reply ? 'Write another reply…' : 'Write your reply…'} value={drafts[t.id] ?? ''} onChange={(e) => setDrafts((d) => ({ ...d, [t.id]: e.target.value }))} maxLength={2000} />
              <div className="mt-1 flex gap-2">
                <button className="rounded bg-blue-600 px-3 py-1 text-white transition hover:bg-blue-700" onClick={() => void sendReply(t)}>Send reply</button>
                {t.status !== 'CLOSED' && <button className="rounded border px-3 py-1 transition hover:bg-slate-100" onClick={() => act(() => api(`/admin/tickets/${t.id}`, { method: 'PATCH', body: { status: 'CLOSED' } }), 'Closed.')}>Close</button>}
                {t.status === 'CLOSED' && <button className="rounded border px-3 py-1 transition hover:bg-slate-100" onClick={() => act(() => api(`/admin/tickets/${t.id}`, { method: 'PATCH', body: { status: 'OPEN' } }), 'Reopened.')}>Reopen</button>}
              </div>
            </li>
          ))}
          {shownTickets.length === 0 && <li className="text-slate-500">{ticketFilter === 'OPEN' ? 'No new messages. 🎉' : 'No messages yet.'}</li>}
        </ul>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={`Review moderation queue (${reviews.length})`}>
          <ul className="space-y-2 text-sm">
            {reviews.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 p-2">
                <span><b>{r.bus.plate}</b> · clean {r.cleanliness}, seats {r.seats}, fan/AC {r.fansAc}, windows {r.windows}, light {r.lighting}{r.comment && ` — “${r.comment}”`}</span>
                <span className="flex gap-2">
                  <button className="rounded bg-emerald-600 px-2 py-1 text-white" onClick={() => act(() => api(`/admin/reviews/${r.id}/moderate`, { method: 'POST', body: { decision: 'APPROVED' } }), 'Review approved.')}>Approve</button>
                  <button className="rounded bg-red-600 px-2 py-1 text-white" onClick={() => act(() => api(`/admin/reviews/${r.id}/moderate`, { method: 'POST', body: { decision: 'REJECTED' } }), 'Review rejected.')}>Reject</button>
                </span>
              </li>
            ))}
            {reviews.length === 0 && <li className="text-slate-500">Nothing waiting.</li>}
          </ul>
        </Card>

        <Card title={`Open incidents (${incidents.length})`}>
          <ul className="space-y-2 text-sm">
            {incidents.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 p-2">
                <span><b>{i.plate}</b> · {i.type.toLowerCase()} <span className="rounded bg-amber-100 px-1.5 text-xs text-amber-900">{i.tier.replace(/_/g, ' ')}</span>{i.description && <div className="text-slate-600">{i.description}</div>}</span>
                <span className="flex gap-2">
                  {i.tier !== 'OFFICIAL_CONFIRMED' && <button className="rounded border px-2 py-1 transition hover:bg-slate-100" onClick={() => act(() => api(`/admin/incidents/${i.id}/confirm`, { method: 'POST' }), 'Marked as officially confirmed.')}>Confirm</button>}
                  <button className="rounded border px-2 py-1 transition hover:bg-slate-100" onClick={() => act(() => api(`/admin/incidents/${i.id}/resolve`, { method: 'POST' }), 'Incident resolved.')}>Resolve</button>
                </span>
              </li>
            ))}
            {incidents.length === 0 && <li className="text-slate-500">No open incidents.</li>}
          </ul>
        </Card>
      </div>

      <Card title="Fleet monitor">
        <div className="overflow-x-auto"><table className="w-full text-left text-sm">
          <thead className="text-xs uppercase text-slate-500"><tr><th className="py-1">Bus</th><th>Route</th><th>Occupancy</th><th>Speed</th><th>Next stop</th></tr></thead>
          <tbody>{fleet.map((b) => (
            <tr key={b.busId} className="border-t"><td className="py-1">{b.plate}</td><td>{routes.find((r) => r.id === b.routeId)?.code}</td><td>{b.occupancyPct}%</td><td>{b.speedKmh} km/h</td><td>{b.nextStopName ?? 'depot'}</td></tr>
          ))}</tbody>
        </table></div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Routes and stops">
          <ul className="space-y-3 text-sm">
            {routes.map((r) => (
              <li key={r.id} className="rounded border border-slate-200 p-2">
                <div className="flex items-center justify-between gap-2">
                  <b>{r.code} · {r.name}</b>
                  <button className="rounded border px-2 py-1 text-xs transition hover:bg-slate-100" onClick={() => act(() => api(`/admin/routes/${r.id}`, { method: 'PATCH', body: { active: !r.active } }), r.active ? 'Route deactivated.' : 'Route activated.')}>{r.active ? 'Deactivate' : 'Activate'}</button>
                </div>
                <ol className="mt-2 space-y-1">
                  {r.stops.map((s, i) => (
                    <li key={s.id} className="flex items-center justify-between rounded bg-slate-100 px-2 py-1">
                      <span>{i + 1}. {s.name}</span>
                      <span className="flex gap-1">
                        <button className="rounded border px-1.5 disabled:opacity-30" disabled={i === 0} onClick={() => void move(r, i, -1)} aria-label={`Move ${s.name} up`}>↑</button>
                        <button className="rounded border px-1.5 disabled:opacity-30" disabled={i === r.stops.length - 1} onClick={() => void move(r, i, 1)} aria-label={`Move ${s.name} down`}>↓</button>
                      </span>
                    </li>
                  ))}
                </ol>
              </li>
            ))}
          </ul>
          <form className="mt-4 space-y-2 border-t pt-3 text-sm" onSubmit={createRoute}>
            <div className="font-medium">Add a new route</div>
            <div className="flex gap-2">
              <input className="w-20 rounded border border-slate-300 px-2 py-1" placeholder="R8" value={rCode} onChange={(e) => setRCode(e.target.value)} required maxLength={10} />
              <input className="flex-1 rounded border border-slate-300 px-2 py-1" placeholder="Route name" value={rName} onChange={(e) => setRName(e.target.value)} required maxLength={120} />
            </div>
            <textarea className="h-24 w-full rounded border border-slate-300 px-2 py-1 font-mono text-xs" placeholder={'One stop per line: name, latitude, longitude\nBus Stand, 16.9605, 82.2376\nCollege Gate, 16.9796, 82.2446'} value={rStops} onChange={(e) => setRStops(e.target.value)} required />
            <button className="rounded bg-blue-600 px-3 py-1.5 text-white transition hover:bg-blue-700">Create route</button>
          </form>
        </Card>

        <Card title="Bus management">
          <ul className="space-y-1 text-sm">
            {buses.map((b) => (
              <li key={b.id} className="flex items-center justify-between rounded border border-slate-200 p-2">
                <span>{b.plate} · {routes.find((r) => r.id === b.routeId)?.code}{b.hasAC ? ' · AC' : ''}{!b.active && ' · (inactive)'}</span>
                <button className="rounded border px-2 py-1 transition hover:bg-slate-100" onClick={() => act(() => api(`/admin/buses/${b.id}`, { method: 'PATCH', body: { active: !b.active } }))}>{b.active ? 'Deactivate' : 'Activate'}</button>
              </li>
            ))}
          </ul>
          <form className="mt-3 flex flex-wrap gap-2 text-sm" onSubmit={(e) => { e.preventDefault(); void act(async () => { await api('/admin/buses', { method: 'POST', body: { plate, routeId: busRoute } }); setPlate(''); }, 'Bus added.'); }}>
            <input className="rounded border border-slate-300 px-2 py-1" placeholder="AP-05-TX-0000" value={plate} onChange={(e) => setPlate(e.target.value)} required />
            <select className="rounded border border-slate-300 bg-white px-2 py-1" value={busRoute} onChange={(e) => setBusRoute(e.target.value)}>{routes.map((r) => <option key={r.id} value={r.id}>{r.code}</option>)}</select>
            <button className="rounded bg-blue-600 px-3 py-1 text-white transition hover:bg-blue-700">Add bus</button>
          </form>
        </Card>
      </div>

      <Card title="Audit log">
        <ul className="max-h-60 space-y-1 overflow-y-auto text-xs text-slate-700">
          {logs.map((l) => <li key={l.id}>{new Date(l.createdAt).toLocaleString()} · {l.actorEmail} · {l.action} {l.entity} {l.detail}</li>)}
          {logs.length === 0 && <li className="text-slate-500">No actions recorded yet.</li>}
        </ul>
      </Card>
    </div>
  );
}
