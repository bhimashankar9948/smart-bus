import { api, Bus } from '../services/api';
import { Card, Gauge, SourceTag, errText, useToast } from './common';

interface Props {
  buses: Bus[];
  stale: boolean;
  selectedBusId: string | null;
  onSelect: (busId: string) => void;
  canReport: boolean;
}

const LEVELS: [string, number, string][] = [
  ['Quiet', 20, 'bg-emerald-600'],
  ['Okay', 55, 'bg-amber-500'],
  ['Crowded', 90, 'bg-red-600'],
];

export default function FleetPanel({ buses, stale, selectedBusId, onSelect, canReport }: Props) {
  const toast = useToast();

  async function report(busId: string, pct: number) {
    try {
      await api(`/buses/${busId}/crowd`, { method: 'POST', body: { occupancyPct: pct } });
      toast('Thanks! When 3 students report, the crowd level on this bus updates.');
    } catch (e) {
      toast(errText(e), 'error');
    }
  }

  return (
    <Card
      title="Buses on this route"
      right={
        stale ? (
          <span className="rounded bg-red-100 px-2 py-0.5 text-xs font-medium text-red-800" role="status">Live feed disconnected</span>
        ) : (
          <span className="text-xs text-emerald-700"><span className="pulse-dot">●</span> Live</span>
        )
      }
    >
      <ul className="space-y-3">
        {buses.map((b) => {
          const selected = b.busId === selectedBusId;
          return (
            <li
              key={b.busId}
              className={`cursor-pointer rounded-lg border p-3 transition ${selected ? 'border-blue-500 ring-2 ring-blue-300' : 'border-slate-200 hover:border-blue-300'}`}
              onClick={() => onSelect(b.busId)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(b.busId); } }}
              tabIndex={0}
              role="button"
              aria-pressed={selected}
              aria-label={`Show ${b.plate} on the map`}
            >
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium">{b.plate}{b.hasAC && <span className="ml-2 rounded bg-sky-100 px-1.5 text-xs text-sky-800">AC</span>}</span>
                <span className="text-slate-500">{b.speedKmh} km/h · next {b.nextStopName ?? 'depot'}</span>
              </div>
              <div className="mt-2"><Gauge pct={b.occupancyPct} label="Occupancy" /></div>
              <div className="mt-2 grid grid-cols-2 gap-2 text-sm text-slate-700">
                <div>Seats free: <b>{b.seatsAvailable}</b>/{b.seatCapacity}</div>
                <div>Standing space: <b>{b.standingSpace}</b>/{b.standingCapacity}</div>
                <div>Confidence: <b>{b.crowdConfidence}%</b>{b.crowdSampleSize > 0 && ` (${b.crowdSampleSize} reports)`}</div>
                <div>
                  {b.demographics ? (
                    <>Women ~{b.demographics.womenPct}% · Students ~{b.demographics.studentPct}%</>
                  ) : (
                    <span className="text-slate-500">Too few passengers for a private aggregate</span>
                  )}
                </div>
              </div>
              <div className="mt-2 text-xs text-slate-500">
                Occupancy<SourceTag source={b.occupancySource} /> Position<SourceTag source={b.telemetrySource} />
                {b.demographics && <>Mix<SourceTag source={b.demographics.source} /></>}
              </div>
              {canReport && (
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t pt-2 text-xs" onClick={(e) => e.stopPropagation()}>
                  <span className="text-slate-600">Are you on this bus? How is it?</span>
                  {LEVELS.map(([label, pct, color]) => (
                    <button key={label} className={`rounded px-2 py-1 font-medium text-white transition hover:opacity-90 active:scale-95 ${color}`} onClick={() => report(b.busId, pct)}>{label}</button>
                  ))}
                </div>
              )}
            </li>
          );
        })}
        {buses.length === 0 && <li className="text-sm text-slate-500">No buses are running on this route right now.</li>}
      </ul>
      <p className="mt-3 text-xs text-slate-500">Passenger mix is an anonymous, rounded aggregate. No individual is identified or stored.</p>
    </Card>
  );
}
