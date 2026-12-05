import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { api, RouteInfo } from '../services/api';
import { Card, errText, useToast } from './common';

interface Commute { id: string; label: string; routeId: string; fromStopId: string; toStopId: string; departTime: string; alarmEnabled: boolean; alarmLeadMin: number }

export default function Commutes({ routes }: { routes: RouteInfo[] }) {
  const toast = useToast();
  const [list, setList] = useState<Commute[]>([]);
  const [label, setLabel] = useState('Home to College');
  const [routeId, setRouteId] = useState(routes[0]?.id ?? '');
  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const [depart, setDepart] = useState('08:15');
  const [lead, setLead] = useState(10);
  const firedRef = useRef(new Set<string>());

  const route = routes.find((r) => r.id === routeId);
  useEffect(() => {
    if (!route) return;
    setFromId(route.stops[0].id);
    setToId(route.stops[route.stops.length - 1].id);
  }, [route]);

  const load = useCallback(() => api<{ commutes: Commute[] }>('/commutes').then((r) => setList(r.commutes)).catch((e) => toast(errText(e), 'error')), [toast]);
  useEffect(() => { load(); }, [load]);

  // In-page departure alarms: fire once per commute per day while the app is open.
  useEffect(() => {
    const check = () => {
      const now = new Date();
      const day = now.toDateString();
      for (const c of list) {
        if (!c.alarmEnabled) continue;
        const [h, m] = c.departTime.split(':').map(Number);
        const at = new Date(now);
        at.setHours(h, m, 0, 0);
        const minsLeft = (at.getTime() - now.getTime()) / 60000;
        const key = `${c.id}-${day}`;
        if (minsLeft <= c.alarmLeadMin && minsLeft > 0 && !firedRef.current.has(key)) {
          firedRef.current.add(key);
          toast(`⏰ Time to leave soon: "${c.label}" departs at ${c.departTime}.`);
          if ('Notification' in window && Notification.permission === 'granted') new Notification('Smart Bus', { body: `${c.label} departs at ${c.departTime}` });
        }
      }
    };
    const t = setInterval(check, 20000);
    check();
    return () => clearInterval(t);
  }, [list, toast]);

  async function add(e: FormEvent) {
    e.preventDefault();
    try {
      await api('/commutes', { method: 'POST', body: { label, routeId, fromStopId: fromId, toStopId: toId, departTime: depart, alarmEnabled: true, alarmLeadMin: lead } });
      if ('Notification' in window && Notification.permission === 'default') void Notification.requestPermission();
      toast('Commute saved with a departure alarm.');
      load();
    } catch (x) { toast(errText(x), 'error'); }
  }
  async function toggle(c: Commute) {
    await api(`/commutes/${c.id}`, { method: 'PATCH', body: { alarmEnabled: !c.alarmEnabled } }).catch((e) => toast(errText(e), 'error'));
    load();
  }
  async function remove(c: Commute) {
    await api(`/commutes/${c.id}`, { method: 'DELETE' }).catch((e) => toast(errText(e), 'error'));
    load();
  }
  const stopName = (c: Commute, id: string) => routes.find((r) => r.id === c.routeId)?.stops.find((s) => s.id === id)?.name ?? '?';

  return (
    <Card title="My saved commutes">
      <ul className="space-y-2">
        {list.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 p-2 text-sm">
            <div><b>{c.label}</b><div className="text-slate-600">{stopName(c, c.fromStopId)} ➔ {stopName(c, c.toStopId)} · leave {c.departTime}</div></div>
            <div className="flex gap-2">
              <button className="rounded border px-2 py-1 transition hover:bg-slate-100" onClick={() => toggle(c)}>{c.alarmEnabled ? `⏰ ${c.alarmLeadMin} min before` : 'Alarm off'}</button>
              <button className="rounded border px-2 py-1 text-red-700 transition hover:bg-slate-100" onClick={() => remove(c)}>Remove</button>
            </div>
          </li>
        ))}
        {list.length === 0 && <li className="text-sm text-slate-500">No saved commute yet. Add one below.</li>}
      </ul>

      <form onSubmit={add} className="mt-4 grid gap-2 border-t pt-3 text-sm sm:grid-cols-2">
        <input className="rounded border border-slate-300 px-2 py-1 sm:col-span-2" value={label} maxLength={60} onChange={(e) => setLabel(e.target.value)} placeholder="Name, e.g. Home to College" required />
        <select className="rounded border border-slate-300 bg-white px-2 py-1 sm:col-span-2" value={routeId} onChange={(e) => setRouteId(e.target.value)}>
          {routes.map((r) => <option key={r.id} value={r.id}>{r.code} · {r.name}</option>)}
        </select>
        <label>From
          <select className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1" value={fromId} onChange={(e) => setFromId(e.target.value)}>
            {route?.stops.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <label>To
          <select className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1" value={toId} onChange={(e) => setToId(e.target.value)}>
            {route?.stops.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <label>Leave at <input type="time" className="mt-1 w-full rounded border border-slate-300 px-2 py-1" value={depart} onChange={(e) => setDepart(e.target.value)} required /></label>
        <label>Alarm (minutes before)
          <input type="number" min={1} max={60} className="mt-1 w-full rounded border border-slate-300 px-2 py-1" value={lead} onChange={(e) => setLead(Math.min(60, Math.max(1, Number(e.target.value) || 10)))} />
        </label>
        <button className="rounded bg-blue-600 px-3 py-2 font-medium text-white transition hover:bg-blue-700 active:scale-[0.99] sm:col-span-2">Save commute</button>
      </form>
      <p className="mt-2 text-xs text-slate-500">Alarms ring while this page is open in your browser.</p>
    </Card>
  );
}
