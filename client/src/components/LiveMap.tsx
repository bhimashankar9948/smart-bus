import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { Bus, RouteInfo } from '../services/api';

const KAKINADA: L.LatLngExpression = [16.9625, 82.2405];

function busIcon(color: string, crowded: boolean, selected: boolean) {
  const ring = selected ? '#facc15' : crowded ? '#dc2626' : '#fff';
  const size = selected ? 28 : 22;
  return L.divIcon({
    className: '',
    html: `<div style="background:${color};border:3px solid ${ring};width:${size}px;height:${size}px;border-radius:8px;box-shadow:0 1px 6px #0007;color:#fff;font-size:${selected ? 15 : 12}px;display:flex;align-items:center;justify-content:center;transition:all .2s">🚌</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

interface Props {
  routes: RouteInfo[];
  buses: Bus[];
  routeId: string;
  selectedBusId: string | null;
  selectedStopId: string;
  onSelectBus: (busId: string) => void;
  onSelectStop: (stopId: string) => void;
}

export default function LiveMap({ routes, buses, routeId, selectedBusId, selectedStopId, onSelectBus, onSelectStop }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const busLayer = useRef<L.LayerGroup | null>(null);
  const markers = useRef(new Map<string, L.Marker>());
  const busesRef = useRef<Bus[]>(buses);
  const cbBus = useRef(onSelectBus);
  const cbStop = useRef(onSelectStop);
  busesRef.current = buses;
  cbBus.current = onSelectBus;
  cbStop.current = onSelectStop;

  useEffect(() => {
    if (!el.current || map.current) return;
    const m = L.map(el.current, { center: KAKINADA, zoom: 13 });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(m);
    busLayer.current = L.layerGroup().addTo(m);
    map.current = m;
    return () => {
      m.remove();
      map.current = null;
      markers.current.clear();
    };
  }, []);

  // Zoom to the route when the route changes
  useEffect(() => {
    const m = map.current;
    const r = routes.find((x) => x.id === routeId);
    if (!m || !r || r.stops.length === 0) return;
    m.fitBounds(L.latLngBounds(r.stops.map((s) => [s.lat, s.lng] as L.LatLngTuple)), { padding: [30, 30] });
  }, [routes, routeId]);

  // Route line and clickable stops
  useEffect(() => {
    const m = map.current;
    const r = routes.find((x) => x.id === routeId);
    if (!m || !r) return;
    const g = L.layerGroup().addTo(m);
    L.polyline(r.stops.map((s) => [s.lat, s.lng] as L.LatLngTuple), { color: r.color, weight: 5, opacity: 0.75 }).addTo(g);
    for (const s of r.stops) {
      const active = s.id === selectedStopId;
      L.circleMarker([s.lat, s.lng], {
        radius: active ? 9 : 6,
        color: active ? '#facc15' : r.color,
        weight: active ? 4 : 3,
        fillColor: '#fff',
        fillOpacity: 1,
      })
        .bindTooltip(active ? `${s.name} (your stop)` : `${s.name}: click to choose as your stop`)
        .on('click', () => cbStop.current(s.id))
        .addTo(g);
    }
    return () => {
      g.remove();
    };
  }, [routes, routeId, selectedStopId]);

  // Bus markers: move existing ones instead of recreating
  useEffect(() => {
    const g = busLayer.current;
    if (!g) return;
    const color = routes.find((r) => r.id === routeId)?.color ?? '#2563eb';
    const live = new Set<string>();
    for (const b of buses) {
      if (b.routeId !== routeId) continue;
      live.add(b.busId);
      const tip = `${b.plate} · ${b.occupancyPct}% full · next: ${b.nextStopName ?? 'depot'}`;
      const icon = busIcon(color, b.occupancyPct >= 85, b.busId === selectedBusId);
      const existing = markers.current.get(b.busId);
      if (existing) {
        existing.setLatLng([b.lat, b.lng]).setIcon(icon).setTooltipContent(tip);
      } else {
        const mk = L.marker([b.lat, b.lng], { icon }).bindTooltip(tip).on('click', () => cbBus.current(b.busId)).addTo(g);
        markers.current.set(b.busId, mk);
      }
    }
    for (const [id, mk] of markers.current) {
      if (!live.has(id)) {
        mk.remove();
        markers.current.delete(id);
      }
    }
  }, [buses, routes, routeId, selectedBusId]);

  // Fly to a bus when it is picked
  useEffect(() => {
    if (!selectedBusId || !map.current) return;
    const b = busesRef.current.find((x) => x.busId === selectedBusId);
    if (b) map.current.flyTo([b.lat, b.lng], Math.max(map.current.getZoom(), 15), { duration: 0.8 });
  }, [selectedBusId]);

  return <div ref={el} className="z-0 h-80 w-full rounded-lg md:h-[30rem]" aria-label="Live bus map. Click a bus or a stop." />;
}
