/* Dependency-free tests for the core logic. Run: npx tsx server/tests/core-logic.test.ts */
import { FleetSimulator } from '../src/services/simulator';
import { RETIRED_DEMO_EMAILS, SEED_BUSES, SEED_ROUTES, SEED_USERS } from '../src/data/seed-data';
import { recommend } from '../src/services/recommendation';
import { predictDay, predictOccupancy } from '../src/services/prediction';
import { aggregateDemographics, comfortScore, crowdConfidence, seatMetrics } from '../src/services/crowd';
import { computeVci, deriveTier, validateRatings, validateTicket } from '../src/services/feedback-logic';
import { BusOption } from '../src/types';

let pass = 0;
let fail = 0;
function check(name: string, cond: boolean, extra = '') {
  if (cond) pass++;
  else {
    fail++;
    console.error(`FAIL: ${name} ${extra}`);
  }
}

const opt = (o: Partial<BusOption>): BusOption => ({
  busId: 'b', plate: 'P', etaSec: 120, occupancyPct: 50, seatsAvailable: 10, standingSpace: 20, hasAC: false,
  comfortScore: 70, crowdConfidence: 50, occupancySource: 'SIMULATED_TELEMETRY', ...o,
});

// Seat metrics
const sm = seatMetrics(100, 40, 30);
check('full bus has no seats or standing space', sm.seatsAvailable === 0 && sm.standingSpace === 0, JSON.stringify(sm));
const sm0 = seatMetrics(0, 40, 30);
check('empty bus has all seats', sm0.seatsAvailable === 40 && sm0.standingSpace === 30);
const sm50 = seatMetrics(50, 40, 30);
check('half full: 35 passengers fill seats first', sm50.passengers === 35 && sm50.seatsAvailable === 5 && sm50.standingSpace === 30, JSON.stringify(sm50));
check('occupancy is clamped', seatMetrics(250, 40, 30).passengers === 70 && seatMetrics(-5, 40, 30).passengers === 0);

// Privacy
check('demographics hidden below minimum sample', aggregateDemographics(4, 0.5, 0.5) === null);
const dm = aggregateDemographics(30, 0.382, 0.71)!;
check('demographics rounded to nearest 5', dm.womenPct === 40 && dm.studentPct === 70, JSON.stringify(dm));

// Confidence
check('driver report is high confidence', crowdConfidence({ source: 'DRIVER_REPORTED', sampleSize: 1, ageSec: 0 }) === 90);
check('confidence decays with age', crowdConfidence({ source: 'DRIVER_REPORTED', sampleSize: 1, ageSec: 900 }) < 40);
check('crowd confidence grows with sample size', crowdConfidence({ source: 'PASSENGER_CROWDSOURCED', sampleSize: 4, ageSec: 0 }) > crowdConfidence({ source: 'PASSENGER_CROWDSOURCED', sampleSize: 1, ageSec: 0 }));

// Comfort
check('AC and emptier is more comfortable', comfortScore({ occupancyPct: 20, hasAC: true, seatsAvailable: 10, vci: 80 }) > comfortScore({ occupancyPct: 90, hasAC: false, seatsAvailable: 0, vci: 80 }));
check('comfort score stays in 0..100', comfortScore({ occupancyPct: 0, hasAC: true, seatsAvailable: 5, vci: 100 }) <= 100 && comfortScore({ occupancyPct: 100, hasAC: false, seatsAvailable: 0, vci: 0 }) >= 0);

// Recommendation
const wait = recommend(opt({ occupancyPct: 95, comfortScore: 30, etaSec: 60 }), opt({ occupancyPct: 40, comfortScore: 75, etaSec: 300 }));
check('crowded current + much better next soon -> WAIT', wait.decision === 'WAIT_FOR_NEXT_BUS', JSON.stringify(wait));
const takeLong = recommend(opt({ occupancyPct: 95, comfortScore: 30, etaSec: 60 }), opt({ occupancyPct: 40, comfortScore: 75, etaSec: 60 + 25 * 60 }));
check('very long wait -> TAKE', takeLong.decision === 'TAKE_CURRENT_BUS');
check('comfortable current -> TAKE', recommend(opt({}), opt({ etaSec: 400 })).decision === 'TAKE_CURRENT_BUS');
check('no next bus -> TAKE', recommend(opt({}), null).decision === 'TAKE_CURRENT_BUS');
check('no buses at all does not throw', recommend(null, null).decision === 'TAKE_CURRENT_BUS');

// Prediction
check('weekday morning peak above midnight', predictOccupancy(2, 9) > predictOccupancy(2, 2) + 50);
check('Sunday quieter than weekday at peak', predictOccupancy(0, 9) < predictOccupancy(2, 9));
const day = predictDay(2);
check('24 hourly entries tagged HISTORICAL_PREDICTED', day.hours.length === 24 && day.hours.every((h) => h.source === 'HISTORICAL_PREDICTED'));
check('peak is a morning or evening rush hour', [9, 17].includes(day.peakHour), String(day.peakHour));
check('quietest service hour is within service window', day.quietestServiceHour >= 6 && day.quietestServiceHour <= 21);

// Reviews
check('rating 0 rejected', !validateRatings({ cleanliness: 0, seats: 3, fansAc: 3, windows: 3, lighting: 3 }).ok);
check('non-integer rating rejected', !validateRatings({ cleanliness: 3.5, seats: 3, fansAc: 3, windows: 3, lighting: 3 }).ok);
check('valid ratings accepted', validateRatings({ cleanliness: 5, seats: 4, fansAc: 3, windows: 2, lighting: 1 }).ok);
check('all 5s -> VCI 100, all 1s -> VCI 0',
  computeVci([{ cleanliness: 5, seats: 5, fansAc: 5, windows: 5, lighting: 5 }]).vci === 100 &&
  computeVci([{ cleanliness: 1, seats: 1, fansAc: 1, windows: 1, lighting: 1 }]).vci === 0);
check('no reviews -> default VCI flagged simulated', computeVci([]).source === 'SIMULATED_DATA' && computeVci([]).reviewCount === 0);

// Incident tiers
const now = Date.now();
const rep = (id: string, ageMin: number) => ({ reporterId: id, createdAt: now - ageMin * 60000, tier: 'UNVERIFIED' as const });
check('3 distinct reporters corroborate', deriveTier('UNVERIFIED', [rep('a', 1), rep('b', 2), rep('c', 3)], now) === 'COMMUNITY_CORROBORATED');
check('same reporter 3 times does not corroborate', deriveTier('UNVERIFIED', [rep('a', 1), rep('a', 2), rep('a', 3)], now) === 'UNVERIFIED');
check('old reports do not corroborate', deriveTier('UNVERIFIED', [rep('a', 1), rep('b', 50), rep('c', 60)], now) === 'UNVERIFIED');
check('official confirmation is never downgraded', deriveTier('OFFICIAL_CONFIRMED', [], now) === 'OFFICIAL_CONFIRMED');

// Simulator
const sim = new FleetSimulator(SEED_ROUTES, SEED_BUSES);
let t = Date.UTC(2026, 11, 3, 3, 30);
let finite = true;
let progressed = false;
const start = sim.snapshot(t)[0];
for (let i = 0; i < 2000; i++) {
  sim.tick(2.5, t);
  t += 2500;
  for (const b of sim.snapshot(t)) {
    if (![b.lat, b.lng, b.occupancyPct, b.speedKmh].every(Number.isFinite) || b.occupancyPct < 0 || b.occupancyPct > 100) finite = false;
  }
}
const end = sim.snapshot(t)[0];
progressed = start.lat !== end.lat || start.lng !== end.lng;
check('simulator stays finite and in range for ~83 min', finite);
check('buses move', progressed);
check('every seeded bus is tracked', sim.snapshot(t).length === SEED_BUSES.length);
check('route filter works', sim.snapshot(t, 'route-r1').length === 3);
const arr = sim.arrivals('route-r1', 'r1-s6', t);
check('arrivals sorted ascending', arr.every((a, i) => i === 0 || arr[i - 1].etaSec <= a.etaSec) && arr.length === 3);
check('unknown stop yields no arrivals', sim.arrivals('route-r1', 'nope', t).length === 0);

const busId = 'bus-1011';
sim.setDriverOverride(busId, 20, 'driver', t);
const ov = sim.snapshot(t).find((b) => b.busId === busId)!;
check('driver override wins and is labelled', ov.occupancyPct === 20 && ov.occupancySource === 'DRIVER_REPORTED');
check('driver override expires', sim.snapshot(t + 16 * 60000).find((b) => b.busId === busId)!.occupancySource !== 'DRIVER_REPORTED');
sim.clearDriverOverride(busId);

sim.addCrowdReport('bus-1012', 40, 'u1', t);
sim.addCrowdReport('bus-1012', 40, 'u2', t);
check('2 crowd reports are not enough', sim.snapshot(t).find((b) => b.busId === 'bus-1012')!.occupancySource === 'SIMULATED_TELEMETRY');
sim.addCrowdReport('bus-1012', 60, 'u3', t);
const cs = sim.snapshot(t).find((b) => b.busId === 'bus-1012')!;
check('3 reports -> crowdsourced median', cs.occupancySource === 'PASSENGER_CROWDSOURCED' && cs.occupancyPct === 40 && cs.crowdSampleSize === 3);
sim.addCrowdReport('bus-1012', 90, 'u3', t);
check('one report per user (replaces, does not stack)', sim.snapshot(t).find((b) => b.busId === 'bus-1012')!.crowdSampleSize === 3);
check('report for unknown bus rejected', sim.addCrowdReport('nope', 10, 'u', t) === false);

// Seed data integrity
const stopIds = SEED_ROUTES.flatMap((r) => r.stops.map((x) => x.id));
check('stop ids are unique across routes', new Set(stopIds).size === stopIds.length);
check('route codes and ids are unique', new Set(SEED_ROUTES.map((r) => r.code)).size === SEED_ROUTES.length && new Set(SEED_ROUTES.map((r) => r.id)).size === SEED_ROUTES.length);
check('every route has 2+ stops, inside the Kakinada region',
  SEED_ROUTES.every((r) => r.stops.length >= 2 && r.stops.every((x) => x.lat > 16.5 && x.lat < 17.5 && x.lng > 81.8 && x.lng < 82.5)));
check('every route has at least one bus', SEED_ROUTES.every((r) => SEED_BUSES.some((b) => b.routeId === r.id)));
check('every bus points to a real route', SEED_BUSES.every((b) => SEED_ROUTES.some((r) => r.id === b.routeId)));
check('bus plates are unique', new Set(SEED_BUSES.map((b) => b.plate)).size === SEED_BUSES.length);
const allStopNames = new Set(SEED_ROUTES.flatMap((r) => r.stops.map((x) => x.name)));
check('Aditya University stop exists', allStopNames.has('Aditya University'));
check('Pragati Engineering College stop exists', allStopNames.has('Pragati Engineering College'));
check('at least 7 routes', SEED_ROUTES.length >= 7);
check('only a STUDENT demo account is seeded', SEED_USERS.length >= 1 && SEED_USERS.every((u) => u.role === 'STUDENT'));
check('old demo staff accounts are on the retire list', ['admin@aptransit.gov.in', 'authority@aptransit.gov.in', 'driver@aprtc-demo.in', 'conductor@aprtc-demo.in'].every((e) => RETIRED_DEMO_EMAILS.includes(e)));

// A long Surampalem route simulates cleanly end to end
const longSim = new FleetSimulator(SEED_ROUTES, SEED_BUSES);
let lt = Date.UTC(2026, 11, 3, 3, 30);
for (let i = 0; i < 4000; i++) { longSim.tick(2.5, lt); lt += 2500; }
const r5 = longSim.snapshot(lt, 'route-r5');
check('route R5 buses stay finite after ~2.8h', r5.length === 2 && r5.every((b) => Number.isFinite(b.lat) && Number.isFinite(b.lng)));
const r5a = longSim.arrivals('route-r5', 'r5-s7', lt);
check('Pragati stop has an ETA for both R5 buses', r5a.length === 2 && r5a.every((a) => a.etaSec >= 0 && a.etaSec < 3 * 3600));

// Messages to the owner
check('valid complaint accepted', validateTicket({ kind: 'COMPLAINT', subject: 'Bus late', message: 'Bus R1 was 20 minutes late today.' }).ok);
check('valid query accepted', validateTicket({ kind: 'QUERY', subject: 'Pass price', message: 'How much is a monthly pass?' }).ok);
check('unknown kind rejected', !validateTicket({ kind: 'SPAM', subject: 'Hello there', message: 'Some long enough message' }).ok);
check('short subject rejected', !validateTicket({ kind: 'QUERY', subject: 'Hi', message: 'Some long enough message' }).ok);
check('short message rejected', !validateTicket({ kind: 'QUERY', subject: 'Hello', message: 'short' }).ok);
check('huge message rejected', !validateTicket({ kind: 'QUERY', subject: 'Hello', message: 'x'.repeat(2001) }).ok);
check('non-string fields rejected', !validateTicket({ kind: 'QUERY', subject: 123, message: {} }).ok);
const tv = validateTicket({ kind: 'QUERY', subject: '  Pass price  ', message: '  How much is a monthly pass?  ' });
check('subject and message are trimmed', tv.ok && tv.subject === 'Pass price' && tv.message === 'How much is a monthly pass?');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
