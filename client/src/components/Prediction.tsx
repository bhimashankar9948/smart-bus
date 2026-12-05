import { useEffect, useState } from 'react';
import { api, RouteInfo } from '../services/api';
import { Card, SourceTag, errText } from './common';

interface Hour { hour: number; label: string; occupancyPct: number; level: string }
interface Pred { hours: Hour[]; peakHour: number; quietestServiceHour: number; source: string }

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const levelColor = (l: string) => (l === 'VERY_HIGH' ? 'bg-red-500' : l === 'HIGH' ? 'bg-amber-500' : l === 'MODERATE' ? 'bg-yellow-400' : 'bg-emerald-500');

export default function Prediction({ route }: { route: RouteInfo }) {
  const [dow, setDow] = useState(new Date().getDay());
  const [data, setData] = useState<Pred | null>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    let live = true;
    api<Pred>(`/predictions/${route.id}?dow=${dow}`).then((d) => live && setData(d)).catch((e) => live && setErr(errText(e)));
    return () => { live = false; };
  }, [route.id, dow]);

  return (
    <Card
      title="Typical crowding through the day"
      right={
        <select className="rounded border border-slate-300 bg-white px-2 py-1 text-sm" value={dow} onChange={(e) => setDow(Number(e.target.value))} aria-label="Day of week">
          {DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
        </select>
      }
    >
      {err && <p className="text-sm text-red-700" role="alert">{err}</p>}
      {data && (
        <>
          <div className="flex h-32 items-end gap-0.5" role="img" aria-label="Predicted occupancy by hour">
            {data.hours.map((h) => (
              <div key={h.hour} className="flex flex-1 flex-col items-center justify-end" title={`${h.label}: ${h.occupancyPct}% (${h.level.replace('_', ' ').toLowerCase()})`}>
                <div className={`w-full rounded-t ${levelColor(h.level)}`} style={{ height: `${Math.max(2, h.occupancyPct)}%` }} />
              </div>
            ))}
          </div>
          <div className="mt-1 flex justify-between text-[10px] text-slate-500"><span>12 AM</span><span>6 AM</span><span>12 PM</span><span>6 PM</span><span>11 PM</span></div>
          <p className="mt-3 text-sm">
            Busiest around <b>{data.hours[data.peakHour].label}</b>. Quietest in service hours around <b>{data.hours[data.quietestServiceHour].label}</b>.
            <SourceTag source={data.source} />
          </p>
          <p className="mt-1 text-xs text-slate-500">Rule-based estimate from day-of-week and time-of-day campus patterns, not live data.</p>
        </>
      )}
    </Card>
  );
}
