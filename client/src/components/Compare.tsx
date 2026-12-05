import { useEffect, useState } from 'react';
import { api, BusOption, Recommendation, RouteInfo } from '../services/api';
import { Card, Gauge, SourceTag, fmtEta, errText } from './common';

interface CompareResp { current: BusOption | null; next: BusOption | null; recommendation: Recommendation }

function BusCard({ title, b }: { title: string; b: BusOption | null }) {
  if (!b) return <div className="rounded-lg border border-dashed border-slate-300 p-3 text-sm text-slate-500">{title}: no bus available</div>;
  return (
    <div className="rounded-lg border border-slate-200 p-3">
      <div className="flex items-center justify-between">
        <div className="text-xs font-semibold uppercase text-slate-500">{title}</div>
        <div className="text-xs text-slate-500">{b.plate}</div>
      </div>
      <div className="mt-1 text-2xl font-bold">{fmtEta(b.etaSec)}</div>
      <div className="mt-2 space-y-2">
        <Gauge pct={b.occupancyPct} label="Occupancy" />
        <dl className="grid grid-cols-2 gap-1 text-sm">
          <dt className="text-slate-500">Seats free</dt><dd className="text-right font-medium">{b.seatsAvailable}</dd>
          <dt className="text-slate-500">Standing space</dt><dd className="text-right font-medium">{b.standingSpace}</dd>
          <dt className="text-slate-500">AC</dt><dd className="text-right font-medium">{b.hasAC ? 'Yes' : 'No'}</dd>
          <dt className="text-slate-500">Comfort</dt><dd className="text-right font-medium">{b.comfortScore}/100</dd>
          <dt className="text-slate-500">Crowd confidence</dt><dd className="text-right font-medium">{b.crowdConfidence}%</dd>
        </dl>
        <div><SourceTag source={b.occupancySource} /></div>
      </div>
    </div>
  );
}

export default function Compare({ route, stopId, onStop }: { route: RouteInfo; stopId: string; onStop: (id: string) => void }) {
  const [data, setData] = useState<CompareResp | null>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    let live = true;
    const load = () =>
      api<CompareResp>(`/routes/${route.id}/stops/${stopId}/compare`)
        .then((d) => { if (live) { setData(d); setErr(''); } })
        .catch((e) => { if (live) setErr(errText(e)); });
    load();
    const t = setInterval(load, 5000);
    return () => { live = false; clearInterval(t); };
  }, [route.id, stopId]);

  const rec = data?.recommendation;
  return (
    <Card
      title="Current vs next bus"
      right={
        <label className="text-sm">
          <span className="mr-2 text-slate-500">Your stop</span>
          <select className="rounded border border-slate-300 bg-white px-2 py-1" value={stopId} onChange={(e) => onStop(e.target.value)}>
            {route.stops.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
      }
    >
      {err && <p className="mb-2 text-sm text-red-700" role="alert">{err}</p>}
      {!data && !err && <p className="text-sm text-slate-500">Loading…</p>}
      {data && (
        <div className="space-y-3">
          {rec && (
            <div className={`rounded-lg p-3 ${rec.decision === 'WAIT_FOR_NEXT_BUS' ? 'bg-amber-50 text-amber-900' : 'bg-emerald-50 text-emerald-900'}`}>
              <div className="font-semibold">{rec.headline}<SourceTag source={rec.source} /></div>
              <ul className="mt-1 list-disc pl-5 text-sm">{rec.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <BusCard title="Current bus" b={data.current} />
            <BusCard title="Next bus" b={data.next} />
          </div>
        </div>
      )}
    </Card>
  );
}
