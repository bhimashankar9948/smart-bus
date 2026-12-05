import { useCallback, useEffect, useState } from 'react';
import { api, BusOption, Bus, Recommendation, RouteInfo } from './services/api';
import { subscribeTelemetry } from './services/socket';
import { useAuth } from './context/AuthContext';
import { useTheme } from './theme';
import { Card, ErrorBoundary, errText, fmtEta, useToast } from './components/common';
import LiveMap from './components/LiveMap';
import Compare from './components/Compare';
import FleetPanel from './components/FleetPanel';
import Prediction from './components/Prediction';
import Feedback from './components/Feedback';
import Commutes from './components/Commutes';
import AuthPanel from './components/AuthPanel';
import AdminPanel from './components/AdminPanel';
import Support from './components/Support';

type View = 'live' | 'plan' | 'community' | 'help' | 'admin' | 'account';
const STALE_MS = 30000;

/** Live "your stop" strip: next bus ETA and advice, refreshed every 5 seconds. */
function NextBusStrip({ route, stopId, onDetails }: { route: RouteInfo; stopId: string; onDetails: () => void }) {
  const [data, setData] = useState<{ current: BusOption | null; recommendation: Recommendation } | null>(null);
  useEffect(() => {
    let live = true;
    const load = () => api<{ current: BusOption | null; recommendation: Recommendation }>(`/routes/${route.id}/stops/${stopId}/compare`).then((d) => live && setData(d)).catch(() => {});
    load();
    const t = setInterval(load, 5000);
    return () => { live = false; clearInterval(t); };
  }, [route.id, stopId]);
  const stop = route.stops.find((s) => s.id === stopId)?.name ?? 'your stop';
  return (
    <div className="fade-in flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 text-sm shadow-sm">
      <div>
        <span className="text-slate-500">Your stop:</span> <b>{stop}</b>
        {data?.current ? <> · next bus in <b>{fmtEta(data.current.etaSec)}</b> ({data.current.plate})</> : <> · no bus on the way</>}
        {data && <div className="text-xs text-slate-600">{data.recommendation.headline}</div>}
      </div>
      <button className="rounded border px-3 py-1 transition hover:bg-slate-100" onClick={onDetails}>Compare buses ➔</button>
    </div>
  );
}

export default function App() {
  const { user, loading, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const toast = useToast();
  const [view, setView] = useState<View>('live');
  const [routes, setRoutes] = useState<RouteInfo[]>([]);
  const [routeId, setRouteId] = useState('');
  const [stopId, setStopId] = useState('');
  const [buses, setBuses] = useState<Bus[]>([]);
  const [selectedBus, setSelectedBus] = useState<string | null>(null);
  const [lastTs, setLastTs] = useState(Date.now());
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    api<{ routes: RouteInfo[] }>('/routes')
      .then((r) => {
        setRoutes(r.routes);
        const first = r.routes[0];
        if (first) { setRouteId(first.id); setStopId(first.stops[first.stops.length - 1].id); }
      })
      .catch((e) => toast(`Could not reach the server: ${errText(e)}`, 'error'));
  }, [toast]);

  useEffect(() => {
    if (!routeId) return;
    api<{ buses: Bus[] }>(`/buses/live?routeId=${routeId}`).then((r) => { setBuses(r.buses); setLastTs(Date.now()); }).catch(() => {});
    return subscribeTelemetry(routeId, (p) => {
      setBuses(p.buses.filter((b) => b.routeId === routeId));
      setLastTs(Date.now());
    });
  }, [routeId]);

  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 5000); return () => clearInterval(t); }, []);

  const route = routes.find((r) => r.id === routeId);
  const stale = now - lastTs > STALE_MS;
  const isAdmin = user?.role === 'ADMIN';
  const avg = buses.length ? Math.round(buses.reduce((s, b) => s + b.occupancyPct, 0) / buses.length) : 0;

  const changeRoute = useCallback((id: string) => {
    setRouteId(id);
    setSelectedBus(null);
    const r = routes.find((x) => x.id === id);
    if (r) setStopId(r.stops[r.stops.length - 1].id);
  }, [routes]);

  const pickStop = useCallback((id: string) => {
    setStopId(id);
    const name = route?.stops.find((s) => s.id === id)?.name;
    if (name) toast(`Your stop is now ${name}.`);
  }, [route, toast]);

  const tabs: [View, string, boolean][] = [
    ['live', '🗺️ Live radar', true],
    ['plan', '🧭 Plan my trip', true],
    ['community', '⭐ Ratings and alerts', true],
    ['help', '💬 Help and complaints', true],
    ['admin', '🛠️ Command center', isAdmin],
    ['account', user ? '👤 My account' : '🔑 Log in', true],
  ];

  if (loading) return <p className="p-6 text-slate-500">Loading…</p>;

  return (
    <div>
      <header className="hero relative text-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 pb-6 pt-5 sm:min-h-[15rem]">
          <div className="flex items-start justify-between gap-3">
            <div className="hero-text">
              <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">🚌 Smart Bus Kakinada</h1>
              <p className="mt-1 max-w-md text-sm text-white/90">Live buses, crowd levels and trip advice for students. Demo data is simulated and labelled.</p>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={toggle} className="rounded-full bg-white/20 px-3 py-1.5 text-sm backdrop-blur transition hover:bg-white/30 active:scale-95" aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}>
                {theme === 'dark' ? '☀️ Light' : '🌙 Dark'}
              </button>
              {user ? (
                <button className="rounded-full bg-white/20 px-3 py-1.5 text-sm backdrop-blur transition hover:bg-white/30" onClick={() => { logout(); setView('live'); }}>Log out</button>
              ) : (
                <button className="rounded-full bg-blue-600 px-3 py-1.5 text-sm font-medium transition hover:bg-blue-500" onClick={() => setView('account')}>Log in</button>
              )}
            </div>
          </div>
          <div className="hero-text mt-auto flex flex-wrap gap-2 text-xs">
            <span className="rounded-full bg-black/40 px-3 py-1 backdrop-blur">🚍 {buses.length} buses on {route?.code ?? '…'}</span>
            <span className="rounded-full bg-black/40 px-3 py-1 backdrop-blur">👥 Average crowd {avg}%</span>
            <span className={`rounded-full px-3 py-1 backdrop-blur ${stale ? 'bg-red-600/80' : 'bg-black/40'}`}>{stale ? '⚠️ Live feed disconnected' : <><span className="pulse-dot">●</span> Live</>}</span>
            {user && <span className="rounded-full bg-black/40 px-3 py-1 backdrop-blur">Hi, {user.name.split(' ')[0]}</span>}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 pb-12">
        <nav className="-mt-px mb-4 flex flex-wrap gap-1 border-b" aria-label="Main">
          {tabs.filter((t) => t[2]).map(([v, label]) => (
            <button key={v} onClick={() => setView(v)} className={`rounded-t px-3 py-2.5 text-sm transition ${view === v ? 'border-b-2 border-blue-600 font-semibold text-blue-700' : 'text-slate-600 hover:bg-slate-100'}`}>{label}</button>
          ))}
        </nav>

        {(view === 'live' || view === 'plan') && routes.length > 0 && (
          <div className="mb-4 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Routes">
            {routes.map((r) => (
              <button
                key={r.id}
                role="tab"
                aria-selected={r.id === routeId}
                onClick={() => changeRoute(r.id)}
                title={r.name}
                className={`flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition active:scale-95 ${r.id === routeId ? 'border-transparent text-white shadow' : 'border-slate-300 bg-white hover:border-slate-400'}`}
                style={r.id === routeId ? { backgroundColor: r.color } : undefined}
              >
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: r.id === routeId ? '#fff' : r.color }} />
                <b>{r.code}</b>
                <span className="hidden max-w-[16rem] truncate sm:inline">{r.name}</span>
              </button>
            ))}
          </div>
        )}

        <ErrorBoundary label="This page">
          {view === 'live' && route && (
            <div className="space-y-4">
              <NextBusStrip route={route} stopId={stopId} onDetails={() => setView('plan')} />
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="fade-in rounded-xl border border-slate-200 bg-white p-2 shadow-sm">
                  <LiveMap routes={routes} buses={buses} routeId={routeId} selectedBusId={selectedBus} selectedStopId={stopId} onSelectBus={setSelectedBus} onSelectStop={pickStop} />
                  <p className="px-1 pt-2 text-xs text-slate-500">Tip: click a bus to follow it, or click a stop to make it your stop.</p>
                </div>
                <FleetPanel buses={buses} stale={stale} selectedBusId={selectedBus} onSelect={setSelectedBus} canReport={user?.role === 'STUDENT'} />
              </div>
            </div>
          )}

          {view === 'plan' && route && (
            <div className="space-y-4">
              <Compare route={route} stopId={stopId} onStop={setStopId} />
              <div className="grid gap-4 lg:grid-cols-2">
                <Prediction route={route} />
                {user ? <Commutes routes={routes} /> : (
                  <Card title="My saved commutes">
                    <p className="text-sm text-slate-600">Log in to save your daily commute and get a departure alarm.</p>
                    <button className="mt-3 rounded bg-blue-600 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-blue-700" onClick={() => setView('account')}>Log in</button>
                  </Card>
                )}
              </div>
            </div>
          )}

          {view === 'community' && <Feedback routes={routes} onLogin={() => setView('account')} />}
          {view === 'help' && <Support onLogin={() => setView('account')} />}
          {view === 'admin' && isAdmin && <AdminPanel />}

          {view === 'account' && (user ? (
            <Card title="My account">
              <dl className="grid max-w-md grid-cols-[8rem_1fr] gap-y-2 text-sm">
                <dt className="text-slate-500">Name</dt><dd>{user.name}</dd>
                <dt className="text-slate-500">Email</dt><dd>{user.email}</dd>
                <dt className="text-slate-500">Role</dt><dd>{isAdmin ? 'Owner (admin)' : 'Student'}</dd>
              </dl>
              <div className="mt-4 flex gap-2">
                <button className="rounded border px-3 py-1.5 text-sm transition hover:bg-slate-100" onClick={() => setView('plan')}>Go to my commutes</button>
                <button className="rounded border px-3 py-1.5 text-sm text-red-700 transition hover:bg-slate-100" onClick={() => { logout(); setView('live'); }}>Log out</button>
              </div>
            </Card>
          ) : <AuthPanel onDone={() => setView('live')} />)}
        </ErrorBoundary>
      </div>
    </div>
  );
}
