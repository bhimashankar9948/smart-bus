import { BusDef, BusOption, BusSnapshot, DataSource, RouteDef } from '../types';
import { Path, buildPath, pointAt } from '../lib/geo';
import { predictOccupancy, istParts } from './prediction';
import { aggregateDemographics, comfortScore, crowdConfidence, median, seatMetrics } from './crowd';

export const DWELL_PER_STOP_SEC = 15;
export const LAYOVER_SEC = 90;
export const OVERRIDE_TTL_MS = 15 * 60 * 1000;
export const CROWD_REPORT_TTL_MS = 10 * 60 * 1000;
export const MIN_CROWD_REPORTS = 3;

interface BusState {
  def: BusDef;
  distKm: number;
  speedKmh: number;
  dwellSec: number;
  wrapPending: boolean;
  phase: number;
}

interface Override {
  occupancyPct: number;
  at: number;
  by: string;
}

interface CrowdReport {
  pct: number;
  at: number;
  userId: string;
}

export interface BusArrival {
  bus: BusSnapshot;
  etaSec: number;
}

function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, n));
}

function hashPhase(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return (h % 6283) / 1000;
}

/** Deterministic pseudo-noise in [0, 1) for a bus phase and a time bucket. */
function noise01(phase: number, bucket: number): number {
  const x = Math.sin(phase * 12.9898 + bucket * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export class FleetSimulator {
  private routes = new Map<string, RouteDef>();
  private paths = new Map<string, Path>();
  private buses = new Map<string, BusState>();
  private overrides = new Map<string, Override>();
  private reports = new Map<string, CrowdReport[]>();
  private vci = new Map<string, number>();

  constructor(routes: RouteDef[], buses: BusDef[]) {
    this.sync(routes, buses);
  }

  /** Rebuild from definitions (after admin edits) while keeping live state of buses that still exist. */
  sync(routes: RouteDef[], buses: BusDef[]): void {
    this.routes = new Map(routes.map((r) => [r.id, r]));
    this.paths = new Map(routes.map((r) => [r.id, buildPath(r.stops)]));

    const next = new Map<string, BusState>();
    const perRouteCount = new Map<string, number>();
    const perRouteTotal = new Map<string, number>();
    for (const b of buses) perRouteTotal.set(b.routeId, (perRouteTotal.get(b.routeId) ?? 0) + 1);

    for (const def of buses) {
      const path = this.paths.get(def.routeId);
      if (!path) continue;
      const old = this.buses.get(def.id);
      if (old && old.def.routeId === def.routeId) {
        old.def = def;
        old.distKm = Math.min(old.distKm, path.totalKm);
        next.set(def.id, old);
        continue;
      }
      const idx = perRouteCount.get(def.routeId) ?? 0;
      perRouteCount.set(def.routeId, idx + 1);
      const total = perRouteTotal.get(def.routeId) ?? 1;
      next.set(def.id, {
        def,
        distKm: (path.totalKm * idx) / total,
        speedKmh: def.baseSpeedKmh,
        dwellSec: 0,
        wrapPending: false,
        phase: hashPhase(def.id),
      });
    }
    this.buses = next;
  }

  setVehicleConditionIndex(map: Map<string, number>): void {
    this.vci = map;
  }

  getRoute(routeId: string): RouteDef | undefined {
    return this.routes.get(routeId);
  }

  getRoutes(): RouteDef[] {
    return [...this.routes.values()];
  }

  hasBus(busId: string): boolean {
    return this.buses.has(busId);
  }

  /** Advance the simulation by dtSec seconds at wall-clock nowMs. */
  tick(dtSec: number, nowMs: number): void {
    for (const st of this.buses.values()) {
      const path = this.paths.get(st.def.routeId);
      if (!path || path.totalKm <= 0) continue;
      let remaining = dtSec;
      let guard = 0;
      while (remaining > 1e-9 && guard++ < 50) {
        if (st.dwellSec > 0) {
          const use = Math.min(st.dwellSec, remaining);
          st.dwellSec -= use;
          remaining -= use;
          st.speedKmh = 0;
          continue;
        }
        if (st.wrapPending) {
          st.distKm = 0;
          st.wrapPending = false;
        }
        const target = st.def.baseSpeedKmh * (0.85 + 0.3 * noise01(st.phase, Math.floor(nowMs / 5000)));
        st.speedKmh = Math.max(5, st.speedKmh + (target - st.speedKmh) * 0.3);
        const kmPerSec = st.speedKmh / 3600;
        const maxDist = kmPerSec * remaining;

        let boundaryIdx = -1;
        for (let i = 0; i < path.cumKm.length; i++) {
          if (path.cumKm[i] > st.distKm + 1e-9) {
            boundaryIdx = i;
            break;
          }
        }
        if (boundaryIdx >= 0 && st.distKm + maxDist >= path.cumKm[boundaryIdx]) {
          const toBoundary = path.cumKm[boundaryIdx] - st.distKm;
          remaining -= toBoundary / kmPerSec;
          st.distKm = path.cumKm[boundaryIdx];
          if (boundaryIdx === path.cumKm.length - 1) {
            st.dwellSec = LAYOVER_SEC;
            st.wrapPending = true;
          } else {
            st.dwellSec = DWELL_PER_STOP_SEC;
          }
        } else {
          st.distKm += maxDist;
          remaining = 0;
        }
      }
    }
  }

  setDriverOverride(busId: string, occupancyPct: number, by: string, nowMs: number): boolean {
    if (!this.buses.has(busId)) return false;
    this.overrides.set(busId, { occupancyPct: clamp(Math.round(occupancyPct), 0, 100), at: nowMs, by });
    return true;
  }

  clearDriverOverride(busId: string): void {
    this.overrides.delete(busId);
  }

  /** One report per user per bus; a newer report replaces the older one. */
  addCrowdReport(busId: string, occupancyPct: number, userId: string, nowMs: number): boolean {
    if (!this.buses.has(busId)) return false;
    const list = (this.reports.get(busId) ?? []).filter((r) => r.userId !== userId && nowMs - r.at <= CROWD_REPORT_TTL_MS);
    list.push({ pct: clamp(Math.round(occupancyPct), 0, 100), at: nowMs, userId });
    this.reports.set(busId, list);
    return true;
  }

  private occupancyFor(st: BusState, nowMs: number): { pct: number; source: DataSource; sample: number; ageSec: number } {
    const ov = this.overrides.get(st.def.id);
    if (ov && nowMs - ov.at <= OVERRIDE_TTL_MS) {
      return { pct: ov.occupancyPct, source: 'DRIVER_REPORTED', sample: 1, ageSec: (nowMs - ov.at) / 1000 };
    }
    const fresh = (this.reports.get(st.def.id) ?? []).filter((r) => nowMs - r.at <= CROWD_REPORT_TTL_MS);
    if (fresh.length >= MIN_CROWD_REPORTS) {
      const newest = Math.max(...fresh.map((r) => r.at));
      return {
        pct: Math.round(median(fresh.map((r) => r.pct))),
        source: 'PASSENGER_CROWDSOURCED',
        sample: fresh.length,
        ageSec: (nowMs - newest) / 1000,
      };
    }
    const p = istParts(nowMs);
    const base = predictOccupancy(p.dow, p.hour, p.minute);
    const wave = 7 * Math.sin(nowMs / 90000 + st.phase);
    return {
      pct: clamp(Math.round(base + st.def.occupancyBias + wave), 0, 100),
      source: 'SIMULATED_TELEMETRY',
      sample: 0,
      ageSec: 0,
    };
  }

  private snapshotOf(st: BusState, nowMs: number): BusSnapshot {
    const path = this.paths.get(st.def.routeId)!;
    const route = this.routes.get(st.def.routeId)!;
    const pos = pointAt(path, st.distKm);
    let nextIdx = -1;
    for (let i = 0; i < path.cumKm.length; i++) {
      if (path.cumKm[i] > st.distKm + 1e-9) {
        nextIdx = i;
        break;
      }
    }
    const nextStop = nextIdx >= 0 ? route.stops[nextIdx] : null;
    const occ = this.occupancyFor(st, nowMs);
    const seats = seatMetrics(occ.pct, st.def.seatCapacity, st.def.standingCapacity);
    const p = istParts(nowMs);
    const campusHours = p.dow >= 1 && p.dow <= 5 && p.hour >= 8 && p.hour <= 18;
    const womenFraction = 0.38 + 0.1 * Math.sin(st.phase + p.hour / 4);
    const studentFraction = (campusHours ? 0.7 : 0.35) + 0.08 * Math.sin(st.phase * 2 + p.hour / 3);
    return {
      busId: st.def.id,
      plate: st.def.plate,
      routeId: st.def.routeId,
      lat: pos.lat,
      lng: pos.lng,
      headingDeg: Math.round(pos.headingDeg),
      speedKmh: Math.round(st.speedKmh * 10) / 10,
      nextStopId: nextStop?.id ?? null,
      nextStopName: nextStop?.name ?? null,
      occupancyPct: occ.pct,
      occupancySource: occ.source,
      crowdSampleSize: occ.sample,
      crowdConfidence: crowdConfidence({ source: occ.source, sampleSize: occ.sample, ageSec: occ.ageSec }),
      seatsAvailable: seats.seatsAvailable,
      standingSpace: seats.standingSpace,
      seatCapacity: st.def.seatCapacity,
      standingCapacity: st.def.standingCapacity,
      hasAC: st.def.hasAC,
      demographics: aggregateDemographics(seats.passengers, womenFraction, studentFraction, 'SIMULATED_DATA'),
      telemetrySource: 'SIMULATED_TELEMETRY',
      ts: nowMs,
    };
  }

  snapshot(nowMs: number, routeId?: string): BusSnapshot[] {
    const out: BusSnapshot[] = [];
    for (const st of this.buses.values()) {
      if (routeId && st.def.routeId !== routeId) continue;
      if (!this.paths.has(st.def.routeId)) continue;
      out.push(this.snapshotOf(st, nowMs));
    }
    return out;
  }

  private etaSecFor(st: BusState, stopIdx: number): number {
    const path = this.paths.get(st.def.routeId)!;
    const avgKmh = st.def.baseSpeedKmh * 0.9;
    const stopDist = path.cumKm[stopIdx];
    let km = stopDist - st.distKm;
    let extra = st.dwellSec;
    let stopsBetween: number;
    if (km < -1e-6) {
      km = path.totalKm - st.distKm + stopDist;
      if (!st.wrapPending) extra += LAYOVER_SEC;
      stopsBetween = path.cumKm.filter((d) => d > st.distKm + 1e-9).length + stopIdx;
    } else {
      km = Math.max(0, km);
      stopsBetween = path.cumKm.filter((d) => d > st.distKm + 1e-9 && d < stopDist - 1e-9).length;
    }
    return Math.round((km / avgKmh) * 3600 + extra + stopsBetween * DWELL_PER_STOP_SEC);
  }

  /** Buses on a route sorted by time to reach the given stop. */
  arrivals(routeId: string, stopId: string, nowMs: number): BusArrival[] {
    const route = this.routes.get(routeId);
    if (!route) return [];
    const stopIdx = route.stops.findIndex((s) => s.id === stopId);
    if (stopIdx < 0) return [];
    const out: BusArrival[] = [];
    for (const st of this.buses.values()) {
      if (st.def.routeId !== routeId) continue;
      out.push({ bus: this.snapshotOf(st, nowMs), etaSec: this.etaSecFor(st, stopIdx) });
    }
    return out.sort((a, b) => a.etaSec - b.etaSec);
  }

  toOption(a: BusArrival): BusOption {
    const vci = this.vci.get(a.bus.busId) ?? DEFAULT_VCI;
    return {
      busId: a.bus.busId,
      plate: a.bus.plate,
      etaSec: a.etaSec,
      occupancyPct: a.bus.occupancyPct,
      seatsAvailable: a.bus.seatsAvailable,
      standingSpace: a.bus.standingSpace,
      hasAC: a.bus.hasAC,
      comfortScore: comfortScore({ occupancyPct: a.bus.occupancyPct, hasAC: a.bus.hasAC, seatsAvailable: a.bus.seatsAvailable, vci }),
      crowdConfidence: a.bus.crowdConfidence,
      occupancySource: a.bus.occupancySource,
    };
  }
}

/** Neutral condition index used until a bus has approved reviews. */
export const DEFAULT_VCI = 70;
