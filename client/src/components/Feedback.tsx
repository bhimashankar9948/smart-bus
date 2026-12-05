import { FormEvent, useCallback, useEffect, useState } from 'react';
import { api, Bus, RouteInfo } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Card, SourceTag, errText, useToast } from './common';

const CATS = [
  ['cleanliness', 'Cleanliness'], ['seats', 'Seats'], ['fansAc', 'Fans / AC'], ['windows', 'Windows'], ['lighting', 'Lighting'],
] as const;
const INCIDENTS = ['BREAKDOWN', 'ACCIDENT', 'DELAY', 'OVERCROWDING', 'SAFETY', 'OTHER'];

interface Condition { vci: number; reviewCount: number; categories: Record<string, number> | null; source: string }
interface Incident { id: string; plate: string; type: string; description: string; tier: string; createdAt: string }
interface PublicReview { id: string; cleanliness: number; seats: number; fansAc: number; windows: number; lighting: number; comment: string; createdAt: string }

const Stars = ({ n }: { n: number }) => <span aria-label={`${n} out of 5`} className="text-amber-500">{'★'.repeat(Math.round(n))}<span className="text-slate-300">{'★'.repeat(5 - Math.round(n))}</span></span>;

export default function Feedback({ routes, onLogin }: { routes: RouteInfo[]; onLogin: () => void }) {
  const { user } = useAuth();
  const toast = useToast();
  const [allBuses, setAllBuses] = useState<Bus[]>([]);
  const [busId, setBusId] = useState('');
  const [ratings, setRatings] = useState<Record<string, number>>({ cleanliness: 3, seats: 3, fansAc: 3, windows: 3, lighting: 3 });
  const [comment, setComment] = useState('');
  const [incidentType, setIncidentType] = useState('BREAKDOWN');
  const [incidentText, setIncidentText] = useState('');
  const [cond, setCond] = useState<Condition | null>(null);
  const [reviews, setReviews] = useState<PublicReview[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);

  useEffect(() => {
    api<{ buses: Bus[] }>('/buses/live').then((r) => {
      setAllBuses(r.buses);
      setBusId((cur) => cur || r.buses[0]?.busId || '');
    }).catch((e) => toast(errText(e), 'error'));
  }, [toast]);

  const loadBus = useCallback((id: string) => {
    if (!id) return;
    api<Condition>(`/buses/${id}/condition`).then(setCond).catch(() => setCond(null));
    api<{ reviews: PublicReview[] }>(`/buses/${id}/reviews`).then((r) => setReviews(r.reviews)).catch(() => setReviews([]));
  }, []);
  useEffect(() => loadBus(busId), [busId, loadBus]);

  const loadIncidents = useCallback(() => api<{ incidents: Incident[] }>('/incidents').then((r) => setIncidents(r.incidents)).catch(() => {}), []);
  useEffect(() => {
    loadIncidents();
    const t = setInterval(loadIncidents, 15000);
    return () => clearInterval(t);
  }, [loadIncidents]);

  async function submitReview(e: FormEvent) {
    e.preventDefault();
    try {
      const r = await api<{ message: string }>(`/buses/${busId}/reviews`, { method: 'POST', body: { ...ratings, comment } });
      toast(r.message);
      setComment('');
    } catch (x) { toast(errText(x), 'error'); }
  }
  async function submitIncident(e: FormEvent) {
    e.preventDefault();
    try {
      await api(`/buses/${busId}/incidents`, { method: 'POST', body: { type: incidentType, description: incidentText } });
      toast('Incident reported. Thank you.');
      setIncidentText('');
      loadIncidents();
    } catch (x) { toast(errText(x), 'error'); }
  }

  const routeCode = (b: Bus) => routes.find((r) => r.id === b.routeId)?.code ?? '';
  const sel = allBuses.find((b) => b.busId === busId);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-4">
        <Card title="Active alerts">
          <ul className="space-y-2 text-sm">
            {incidents.map((i) => (
              <li key={i.id} className="rounded border border-slate-200 p-2">
                <b>{i.plate}</b> · {i.type.toLowerCase()}
                <span className="ml-1 rounded bg-amber-100 px-1.5 text-xs text-amber-900">{i.tier.replace(/_/g, ' ')}</span>
                {i.description && <div className="text-slate-600">{i.description}</div>}
              </li>
            ))}
            {incidents.length === 0 && <li className="text-slate-500">No active alerts in the last 6 hours. 🎉</li>}
          </ul>
        </Card>

        <Card title="What students say" right={sel && <span className="text-xs text-slate-500">{sel.plate}</span>}>
          <label className="block text-sm">Choose a bus
            <select className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1" value={busId} onChange={(e) => setBusId(e.target.value)}>
              {allBuses.map((b) => <option key={b.busId} value={b.busId}>{routeCode(b)} · {b.plate}{b.hasAC ? ' (AC)' : ''}</option>)}
            </select>
          </label>
          {cond && (
            <div className="mt-3">
              <div className="text-sm">Condition index: <b>{cond.vci}/100</b> · {cond.reviewCount} approved review{cond.reviewCount === 1 ? '' : 's'}<SourceTag source={cond.source} /></div>
              {cond.categories ? (
                <ul className="mt-2 space-y-1 text-sm">
                  {CATS.map(([k, label]) => (
                    <li key={k} className="flex items-center justify-between"><span>{label}</span><Stars n={cond.categories![k] ?? 0} /></li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-slate-500">No approved reviews yet, so the score is a default. Be the first to rate this bus.</p>
              )}
            </div>
          )}
          <ul className="mt-3 space-y-2 text-sm">
            {reviews.filter((r) => r.comment).map((r) => (
              <li key={r.id} className="rounded border border-slate-200 p-2">
                <div className="text-xs text-slate-500">{new Date(r.createdAt).toLocaleDateString()}</div>
                “{r.comment}”
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="space-y-4">
        <Card title="Rate this bus">
          {user?.role === 'STUDENT' ? (
            <form onSubmit={submitReview} className="space-y-2">
              {CATS.map(([k, label]) => (
                <label key={k} className="flex items-center justify-between text-sm">{label}
                  <span className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button type="button" key={n} aria-label={`${label}: ${n} star${n > 1 ? 's' : ''}`} onClick={() => setRatings({ ...ratings, [k]: n })}
                        className={`text-2xl leading-none transition hover:scale-125 ${n <= ratings[k] ? 'text-amber-500' : 'text-slate-300'}`}>★</button>
                    ))}
                  </span>
                </label>
              ))}
              <input className="w-full rounded border border-slate-300 px-2 py-1 text-sm" placeholder="Optional comment" maxLength={500} value={comment} onChange={(e) => setComment(e.target.value)} />
              <button className="w-full rounded bg-blue-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-blue-700 active:scale-[0.99]">Submit rating</button>
              <p className="text-xs text-slate-500">Reviews appear after the owner approves them.</p>
            </form>
          ) : user ? (
            <p className="text-sm text-slate-500">Ratings are for student accounts.</p>
          ) : (
            <p className="text-sm text-slate-600">Please <button className="text-blue-700 underline" onClick={onLogin}>log in as a student</button> to rate a bus.</p>
          )}
        </Card>

        <Card title="Report a problem">
          {user ? (
            <form onSubmit={submitIncident} className="space-y-2">
              <select className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-sm" value={incidentType} onChange={(e) => setIncidentType(e.target.value)}>
                {INCIDENTS.map((t) => <option key={t}>{t}</option>)}
              </select>
              <input className="w-full rounded border border-slate-300 px-2 py-1 text-sm" placeholder="What happened?" maxLength={500} value={incidentText} onChange={(e) => setIncidentText(e.target.value)} />
              <button className="w-full rounded bg-red-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-red-700 active:scale-[0.99]">Report incident for {sel?.plate ?? 'this bus'}</button>
              <p className="text-xs text-slate-500">When 3 different students report the same problem, it is marked “community corroborated”.</p>
            </form>
          ) : (
            <p className="text-sm text-slate-600">Please <button className="text-blue-700 underline" onClick={onLogin}>log in</button> to report a problem.</p>
          )}
        </Card>
      </div>
    </div>
  );
}
