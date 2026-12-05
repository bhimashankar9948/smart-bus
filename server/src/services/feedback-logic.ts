import { IncidentTier, IncidentType, INCIDENT_TYPES } from '../types';

export const RATING_KEYS = ['cleanliness', 'seats', 'fansAc', 'windows', 'lighting'] as const;
export type RatingKey = (typeof RATING_KEYS)[number];
export type Ratings = Record<RatingKey, number>;

export function isValidRating(n: unknown): n is number {
  return typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 5;
}

export function validateRatings(input: Partial<Record<RatingKey, unknown>>): { ok: true; ratings: Ratings } | { ok: false; error: string } {
  const out = {} as Ratings;
  for (const key of RATING_KEYS) {
    const v = input[key];
    if (!isValidRating(v)) return { ok: false, error: `${key} must be a whole number from 1 to 5` };
    out[key] = v;
  }
  return { ok: true, ratings: out };
}

export interface VciResult {
  vci: number;
  reviewCount: number;
  categories: Ratings | null;
  source: 'PASSENGER_CROWDSOURCED' | 'SIMULATED_DATA';
}

/**
 * Vehicle Condition Index (0-100) from approved reviews only. Each category
 * is averaged on its 1-5 scale; the composite maps the mean of the five to 0-100.
 */
export function computeVci(reviews: Ratings[], defaultVci = 70): VciResult {
  if (reviews.length === 0) {
    return { vci: defaultVci, reviewCount: 0, categories: null, source: 'SIMULATED_DATA' };
  }
  const sums = { cleanliness: 0, seats: 0, fansAc: 0, windows: 0, lighting: 0 } as Ratings;
  for (const r of reviews) for (const k of RATING_KEYS) sums[k] += r[k];
  const categories = {} as Ratings;
  let total = 0;
  for (const k of RATING_KEYS) {
    categories[k] = Math.round((sums[k] / reviews.length) * 100) / 100;
    total += categories[k];
  }
  const mean = total / RATING_KEYS.length;
  return {
    vci: Math.round(((mean - 1) / 4) * 100),
    reviewCount: reviews.length,
    categories,
    source: 'PASSENGER_CROWDSOURCED',
  };
}

export function isIncidentType(v: unknown): v is IncidentType {
  return typeof v === 'string' && (INCIDENT_TYPES as readonly string[]).includes(v);
}

export const CORROBORATION_WINDOW_MS = 30 * 60 * 1000;
export const CORROBORATION_MIN_REPORTERS = 3;

export interface IncidentLite {
  reporterId: string;
  createdAt: number;
  tier: IncidentTier;
}

/**
 * Community corroboration: at least three different reporters flagged the same
 * type on the same bus within 30 minutes. Official confirmation is never downgraded.
 */
export function deriveTier(current: IncidentTier, relatedReports: IncidentLite[], nowMs: number): IncidentTier {
  if (current === 'OFFICIAL_CONFIRMED') return current;
  const distinct = new Set(
    relatedReports.filter((r) => nowMs - r.createdAt <= CORROBORATION_WINDOW_MS).map((r) => r.reporterId),
  );
  return distinct.size >= CORROBORATION_MIN_REPORTERS ? 'COMMUNITY_CORROBORATED' : current;
}

export const TICKET_KINDS = ['QUERY', 'COMPLAINT'] as const;
export type TicketKind = (typeof TICKET_KINDS)[number];
export const TICKET_STATUSES = ['OPEN', 'ANSWERED', 'CLOSED'] as const;

export function validateTicket(input: { kind?: unknown; subject?: unknown; message?: unknown }):
  | { ok: true; kind: TicketKind; subject: string; message: string }
  | { ok: false; error: string } {
  if (typeof input.kind !== 'string' || !(TICKET_KINDS as readonly string[]).includes(input.kind)) {
    return { ok: false, error: 'Choose Query or Complaint' };
  }
  const subject = typeof input.subject === 'string' ? input.subject.trim() : '';
  const message = typeof input.message === 'string' ? input.message.trim() : '';
  if (subject.length < 3 || subject.length > 100) return { ok: false, error: 'Subject must be 3 to 100 characters' };
  if (message.length < 10 || message.length > 2000) return { ok: false, error: 'Message must be 10 to 2000 characters' };
  return { ok: true, kind: input.kind as TicketKind, subject, message };
}
