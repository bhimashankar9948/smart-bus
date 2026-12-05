const BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? '';
const TOKEN_KEY = 'smartbus.token';

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}
export function setToken(t: string | null) {
  try {
    if (t) localStorage.setItem(TOKEN_KEY, t);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage unavailable */
  }
}

let onUnauthorized: () => void = () => {};
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn;
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const token = getToken();
  const res = await fetch(`${BASE}/api${path}`, {
    method: opts.method ?? 'GET',
    headers: { ...(opts.body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && token) onUnauthorized();
  if (!res.ok) throw new ApiError(res.status, data?.error ?? `Request failed (${res.status})`);
  return data as T;
}

export interface Stop { id: string; name: string; lat: number; lng: number }
export interface RouteInfo { id: string; code: string; name: string; color: string; stops: Stop[] }
export interface Demographics { womenPct: number; studentPct: number; source: string; note: string }
export interface Bus {
  busId: string; plate: string; routeId: string; lat: number; lng: number; headingDeg: number; speedKmh: number;
  nextStopName: string | null; occupancyPct: number; occupancySource: string; crowdSampleSize: number; crowdConfidence: number;
  seatsAvailable: number; standingSpace: number; seatCapacity: number; standingCapacity: number; hasAC: boolean;
  demographics: Demographics | null; telemetrySource: string; ts: number;
}
export interface BusOption {
  busId: string; plate: string; etaSec: number; occupancyPct: number; seatsAvailable: number; standingSpace: number;
  hasAC: boolean; comfortScore: number; crowdConfidence: number; occupancySource: string;
}
export interface Recommendation {
  decision: 'TAKE_CURRENT_BUS' | 'WAIT_FOR_NEXT_BUS'; headline: string; reasons: string[]; waitMinutes: number; source: string;
}

export const SOURCE_LABEL: Record<string, string> = {
  SIMULATED_DATA: 'SIMULATED DATA',
  SIMULATED_TELEMETRY: 'SIMULATED TELEMETRY',
  HISTORICAL_PREDICTED: 'HISTORICAL PREDICTED',
  DRIVER_REPORTED: 'DRIVER REPORTED',
  PASSENGER_CROWDSOURCED: 'PASSENGER CROWDSOURCED',
};
