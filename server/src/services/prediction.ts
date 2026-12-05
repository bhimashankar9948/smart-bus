import { DataSource } from '../types';

export const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export interface IstParts {
  /** 0 = Sunday ... 6 = Saturday */
  dow: number;
  hour: number;
  minute: number;
}

/** Wall-clock parts in India Standard Time for a given instant. */
export function istParts(ms: number): IstParts {
  const d = new Date(ms + IST_OFFSET_MS);
  return { dow: d.getUTCDay(), hour: d.getUTCHours(), minute: d.getUTCMinutes() };
}

/** Rule-based weekday curve for a university campus corridor (percent of total capacity). */
const WEEKDAY_CURVE = [
  3, 3, 2, 2, 3, 6, 14, 38, 78, 85, 55, 40, 48, 50, 42, 55, 80, 88, 70, 45, 28, 18, 10, 5,
];

export function dayFactor(dow: number): number {
  if (dow === 0) return 0.35; // Sunday
  if (dow === 6) return 0.6; // Saturday
  return 1;
}

export type CrowdLevel = 'LOW' | 'MODERATE' | 'HIGH' | 'VERY_HIGH';

export function crowdLevel(pct: number): CrowdLevel {
  if (pct < 35) return 'LOW';
  if (pct < 65) return 'MODERATE';
  if (pct < 85) return 'HIGH';
  return 'VERY_HIGH';
}

function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, n));
}

/** Predicted occupancy percent for a given hour and day of week. Interpolates between hours. */
export function predictOccupancy(dow: number, hour: number, minute = 0, routeFactor = 1): number {
  const h = clamp(Math.floor(hour), 0, 23);
  const next = WEEKDAY_CURVE[(h + 1) % 24];
  const t = clamp(minute, 0, 59) / 60;
  const base = WEEKDAY_CURVE[h] + (next - WEEKDAY_CURVE[h]) * t;
  return Math.round(clamp(base * dayFactor(dow) * routeFactor, 0, 100));
}

export interface HourPrediction {
  hour: number;
  label: string;
  occupancyPct: number;
  level: CrowdLevel;
  source: DataSource;
}

export interface DayPrediction {
  dow: number;
  hours: HourPrediction[];
  peakHour: number;
  quietestServiceHour: number;
  bestTravelWindows: number[];
  source: DataSource;
}

function hourLabel(h: number): string {
  const suffix = h < 12 ? 'AM' : 'PM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:00 ${suffix}`;
}

/** 24-hour prediction for a day of week. Service hours for "quietest" are 6:00 to 21:59. */
export function predictDay(dow: number, routeFactor = 1): DayPrediction {
  const hours: HourPrediction[] = [];
  for (let h = 0; h < 24; h++) {
    const occupancyPct = predictOccupancy(dow, h, 0, routeFactor);
    hours.push({ hour: h, label: hourLabel(h), occupancyPct, level: crowdLevel(occupancyPct), source: 'HISTORICAL_PREDICTED' });
  }
  let peak = hours[0];
  for (const h of hours) if (h.occupancyPct > peak.occupancyPct) peak = h;
  const service = hours.filter((h) => h.hour >= 6 && h.hour <= 21);
  let quiet = service[0];
  for (const h of service) if (h.occupancyPct < quiet.occupancyPct) quiet = h;
  const best = service.filter((h) => h.level === 'LOW').map((h) => h.hour);
  return {
    dow,
    hours,
    peakHour: peak.hour,
    quietestServiceHour: quiet.hour,
    bestTravelWindows: best,
    source: 'HISTORICAL_PREDICTED',
  };
}
