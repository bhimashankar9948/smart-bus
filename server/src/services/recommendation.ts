import { BusOption, DataSource, RecommendationDecision } from '../types';

export interface Recommendation {
  decision: RecommendationDecision;
  headline: string;
  reasons: string[];
  waitMinutes: number;
  comfortDelta: number;
  source: DataSource;
}

export const CROWDED_THRESHOLD_PCT = 85;
export const LOW_COMFORT_THRESHOLD = 45;
export const MAX_WORTHWHILE_WAIT_MIN = 10;

const minutes = (sec: number) => Math.max(0, Math.round(sec / 60));

/**
 * Decision engine: should the student board the bus arriving first, or wait
 * for the following bus on the same route?
 */
export function recommend(current: BusOption | null, next: BusOption | null): Recommendation {
  if (!current) {
    return {
      decision: 'TAKE_CURRENT_BUS',
      headline: 'No bus is currently tracked on this route.',
      reasons: ['There is no live bus to compare, so no waiting advice can be given.'],
      waitMinutes: 0,
      comfortDelta: 0,
      source: 'SIMULATED_DATA',
    };
  }
  if (!next) {
    return {
      decision: 'TAKE_CURRENT_BUS',
      headline: 'Take the current bus.',
      reasons: ['There is no later bus on this route to compare against.'],
      waitMinutes: 0,
      comfortDelta: 0,
      source: 'SIMULATED_DATA',
    };
  }

  const gapMin = minutes(next.etaSec - current.etaSec);
  const comfortDelta = next.comfortScore - current.comfortScore;
  const currentCrowded = current.occupancyPct >= CROWDED_THRESHOLD_PCT || current.comfortScore < LOW_COMFORT_THRESHOLD;

  const reasons: string[] = [];
  let decision: RecommendationDecision = 'TAKE_CURRENT_BUS';

  if (currentCrowded && comfortDelta >= 15 && gapMin <= MAX_WORTHWHILE_WAIT_MIN) {
    decision = 'WAIT_FOR_NEXT_BUS';
    reasons.push(`The current bus is ${current.occupancyPct}% full with comfort ${current.comfortScore}/100.`);
    reasons.push(`The next bus is ${next.occupancyPct}% full with comfort ${next.comfortScore}/100 (${comfortDelta} points better).`);
    reasons.push(`It arrives only ${gapMin} min after the current bus.`);
  } else if (gapMin <= 4 && comfortDelta >= 25) {
    decision = 'WAIT_FOR_NEXT_BUS';
    reasons.push(`The next bus is much more comfortable (+${comfortDelta} points) and arrives just ${gapMin} min later.`);
  } else {
    reasons.push(
      currentCrowded
        ? `The current bus is crowded, but waiting ${gapMin} min would not improve comfort enough (${comfortDelta >= 0 ? '+' : ''}${comfortDelta}).`
        : `The current bus is comfortable enough (${current.occupancyPct}% full, comfort ${current.comfortScore}/100).`,
    );
    if (gapMin > MAX_WORTHWHILE_WAIT_MIN) reasons.push(`The next bus is ${gapMin} min behind, which is a long wait.`);
  }

  const sources: DataSource[] = [current.occupancySource, next.occupancySource];
  const source: DataSource = sources.includes('DRIVER_REPORTED')
    ? 'DRIVER_REPORTED'
    : sources.includes('PASSENGER_CROWDSOURCED')
      ? 'PASSENGER_CROWDSOURCED'
      : 'SIMULATED_TELEMETRY';

  return {
    decision,
    headline: decision === 'TAKE_CURRENT_BUS' ? 'Take the current bus.' : `Wait for the next bus (about ${gapMin} min later).`,
    reasons,
    waitMinutes: decision === 'WAIT_FOR_NEXT_BUS' ? gapMin : 0,
    comfortDelta,
    source,
  };
}
