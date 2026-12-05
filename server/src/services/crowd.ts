import { DataSource, Demographics } from '../types';

function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, n));
}

export function totalCapacity(seatCapacity: number, standingCapacity: number): number {
  return Math.max(1, seatCapacity + standingCapacity);
}

export interface SeatMetrics {
  passengers: number;
  seatsAvailable: number;
  standingSpace: number;
}

/**
 * Seat availability is derived separately from the overall percentage:
 * passengers take seats first, the overflow stands.
 */
export function seatMetrics(occupancyPct: number, seatCapacity: number, standingCapacity: number): SeatMetrics {
  const pct = clamp(occupancyPct, 0, 100);
  const passengers = Math.round((pct / 100) * totalCapacity(seatCapacity, standingCapacity));
  const seatsAvailable = Math.max(0, seatCapacity - passengers);
  const standing = Math.max(0, passengers - seatCapacity);
  const standingSpace = Math.max(0, standingCapacity - standing);
  return { passengers, seatsAvailable, standingSpace };
}

export interface ConfidenceInput {
  source: DataSource;
  sampleSize: number;
  ageSec: number;
}

/** Crowd confidence 0-100 from source, sample size and freshness. */
export function crowdConfidence({ source, sampleSize, ageSec }: ConfidenceInput): number {
  let base: number;
  switch (source) {
    case 'DRIVER_REPORTED':
      base = 90;
      break;
    case 'PASSENGER_CROWDSOURCED':
      base = Math.min(80, 20 * Math.max(0, sampleSize));
      break;
    case 'HISTORICAL_PREDICTED':
      base = 40;
      break;
    default:
      base = 35;
  }
  const freshness = clamp(1 - Math.max(0, ageSec) / 900, 0.3, 1);
  return Math.round(clamp(base * freshness, 0, 100));
}

const round5 = (n: number) => Math.round(n / 5) * 5;

/** Minimum number of passengers before any aggregate is shown (privacy). */
export const MIN_DEMOGRAPHIC_SAMPLE = 5;

/**
 * Anonymous aggregate only: rounded to the nearest 5 percent and hidden
 * when too few passengers are aboard to avoid singling anyone out.
 */
export function aggregateDemographics(
  passengers: number,
  womenFraction: number,
  studentFraction: number,
  source: DataSource = 'SIMULATED_DATA',
): Demographics | null {
  if (passengers < MIN_DEMOGRAPHIC_SAMPLE) return null;
  return {
    womenPct: clamp(round5(womenFraction * 100), 0, 100),
    studentPct: clamp(round5(studentFraction * 100), 0, 100),
    source,
    note: 'Anonymous aggregate estimate. No individual passenger data is stored.',
  };
}

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/**
 * Comfort score 0-100 combining crowding, AC, seat availability and the
 * bus condition index (VCI, 0-100).
 */
export function comfortScore(input: { occupancyPct: number; hasAC: boolean; seatsAvailable: number; vci: number }): number {
  const score =
    100 - 0.55 * clamp(input.occupancyPct, 0, 100) + (input.hasAC ? 8 : 0) + 0.15 * (clamp(input.vci, 0, 100) - 50) + (input.seatsAvailable > 0 ? 6 : 0);
  return Math.round(clamp(score, 0, 100));
}
