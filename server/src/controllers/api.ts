import { Request, Response, Router } from 'express';
import bcrypt from 'bcryptjs';
import { audit, loadFleetDefs, prisma } from '../services/db';
import { FleetSimulator, DEFAULT_VCI } from '../services/simulator';
import { recommend } from '../services/recommendation';
import { istParts, predictDay } from '../services/prediction';
import { RATING_KEYS, TICKET_STATUSES, computeVci, deriveTier, isIncidentType, validateRatings, validateTicket } from '../services/feedback-logic';
import { authenticate, requireRole, signToken } from '../middleware/auth';
import { DATA_SOURCE_LABEL } from '../types';

const OPS = ['TRANSIT_AUTHORITY', 'ADMIN'] as const;
const CREW = ['DRIVER', 'CONDUCTOR'] as const;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export function buildApi(sim: FleetSimulator, onFleetChanged: () => Promise<void>): Router {
  const api = Router();

  // ---------- Auth ----------
  api.post('/auth/register', async (req, res) => {
    const email = str(req.body?.email).toLowerCase();
    const name = str(req.body?.name, 80);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!EMAIL_RE.test(email) || !name || password.length < 8) {
      return res.status(400).json({ error: 'A valid email, a name, and a password of 8+ characters are required' });
    }
    if (await prisma.user.findUnique({ where: { email } })) return res.status(409).json({ error: 'Email already registered' });
    // Public registration always creates a STUDENT. Elevated roles are assigned by an admin.
    const u = await prisma.user.create({ data: { email, name, role: 'STUDENT', passwordHash: await bcrypt.hash(password, 10) } });
    const user = { id: u.id, email: u.email, role: 'STUDENT' as const, assignedBusId: null };
    res.status(201).json({ token: signToken(user), user: { ...user, name: u.name } });
  });

  api.post('/auth/login', async (req, res) => {
    const email = str(req.body?.email).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const u = await prisma.user.findUnique({ where: { email } });
    const ok = u ? await bcrypt.compare(password, u.passwordHash) : false;
    if (!u || !ok) return res.status(401).json({ error: 'Invalid email or password' });
    const user = { id: u.id, email: u.email, role: u.role as never, assignedBusId: u.assignedBusId };
    res.json({ token: signToken(user), user: { ...user, name: u.name } });
  });

  api.get('/auth/me', authenticate, async (req, res) => {
    const u = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!u) return res.status(401).json({ error: 'Account no longer exists' });
    res.json({ user: { id: u.id, email: u.email, name: u.name, role: u.role, assignedBusId: u.assignedBusId } });
  });

  // ---------- Public transit data ----------
  api.get('/meta/sources', (_req, res) => res.json(DATA_SOURCE_LABEL));

  api.get('/routes', (_req, res) => res.json({ routes: sim.getRoutes() }));

  api.get('/buses/live', (req, res) => {
    const routeId = typeof req.query.routeId === 'string' ? req.query.routeId : undefined;
    res.json({ buses: sim.snapshot(Date.now(), routeId), ts: Date.now() });
  });

  /** Current bus, next bus, side-by-side comparison and recommendation for a stop. */
  api.get('/routes/:routeId/stops/:stopId/compare', async (req, res) => {
    const arrivals = sim.arrivals(req.params.routeId, req.params.stopId, Date.now());
    if (!sim.getRoute(req.params.routeId)) return res.status(404).json({ error: 'Route not found' });
    const options = arrivals.map((a) => sim.toOption(a));
    const [current, next] = [options[0] ?? null, options[1] ?? null];
    res.json({ current, next, upcoming: options.slice(2), recommendation: recommend(current, next), ts: Date.now() });
  });

  api.get('/predictions/:routeId', (req, res) => {
    const route = sim.getRoute(req.params.routeId);
    if (!route) return res.status(404).json({ error: 'Route not found' });
    const dowParam = Number(req.query.dow);
    const dow = Number.isInteger(dowParam) && dowParam >= 0 && dowParam <= 6 ? dowParam : istParts(Date.now()).dow;
    res.json({ routeId: route.id, ...predictDay(dow) });
  });

  // ---------- Crew reports ----------
  api.post('/buses/:busId/occupancy', authenticate, requireRole(...CREW), (req, res) => {
    const pct = Number(req.body?.occupancyPct);
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) return res.status(400).json({ error: 'occupancyPct must be 0-100' });
    if (req.user!.assignedBusId !== req.params.busId) return res.status(403).json({ error: 'You can only report for your assigned bus' });
    if (!sim.setDriverOverride(req.params.busId, pct, req.user!.email, Date.now())) return res.status(404).json({ error: 'Bus not found' });
    res.json({ ok: true, source: 'DRIVER_REPORTED' });
  });

  api.post('/buses/:busId/crowd', authenticate, requireRole('STUDENT'), (req, res) => {
    const pct = Number(req.body?.occupancyPct);
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) return res.status(400).json({ error: 'occupancyPct must be 0-100' });
    if (!sim.addCrowdReport(req.params.busId, pct, req.user!.id, Date.now())) return res.status(404).json({ error: 'Bus not found' });
    res.json({ ok: true, source: 'PASSENGER_CROWDSOURCED' });
  });

  // ---------- Reviews (5 categories) ----------
  api.get('/buses/:busId/condition', async (req, res) => {
    const rows = await prisma.review.findMany({ where: { busId: req.params.busId, status: 'APPROVED' } });
    res.json(computeVci(rows, DEFAULT_VCI));
  });

  api.get('/buses/:busId/reviews', async (req, res) => {
    const rows = await prisma.review.findMany({
      where: { busId: req.params.busId, status: 'APPROVED' },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    res.json({
      reviews: rows.map((r) => ({
        id: r.id, cleanliness: r.cleanliness, seats: r.seats, fansAc: r.fansAc, windows: r.windows, lighting: r.lighting,
        comment: r.comment, createdAt: r.createdAt,
      })),
    });
  });

  api.post('/buses/:busId/reviews', authenticate, requireRole('STUDENT'), async (req, res) => {
    const v = validateRatings(req.body ?? {});
    if (!v.ok) return res.status(400).json({ error: v.error });
    if (!(await prisma.bus.findUnique({ where: { id: req.params.busId } }))) return res.status(404).json({ error: 'Bus not found' });
    const r = await prisma.review.create({
      data: { busId: req.params.busId, userId: req.user!.id, ...v.ratings, comment: str(req.body?.comment, 500), status: 'PENDING' },
    });
    res.status(201).json({ id: r.id, status: r.status, message: 'Thanks. Your review will appear after moderation.' });
  });

  // ---------- Incidents ----------
  api.get('/incidents', async (_req, res) => {
    const since = new Date(Date.now() - 6 * 60 * 60 * 1000);
    const rows = await prisma.incident.findMany({
      where: { resolved: false, createdAt: { gte: since } },
      include: { bus: { select: { plate: true, routeId: true } } },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    res.json({
      incidents: rows.map((i) => ({
        id: i.id, busId: i.busId, plate: i.bus.plate, routeId: i.bus.routeId, type: i.type,
        description: i.description, tier: i.tier, createdAt: i.createdAt,
      })),
    });
  });

  api.post('/buses/:busId/incidents', authenticate, async (req, res) => {
    if (!isIncidentType(req.body?.type)) return res.status(400).json({ error: 'Invalid incident type' });
    if (!(await prisma.bus.findUnique({ where: { id: req.params.busId } }))) return res.status(404).json({ error: 'Bus not found' });
    const created = await prisma.incident.create({
      data: { busId: req.params.busId, reporterId: req.user!.id, type: req.body.type, description: str(req.body?.description, 500) },
    });
    const related = await prisma.incident.findMany({ where: { busId: created.busId, type: created.type, resolved: false } });
    const tier = deriveTier('UNVERIFIED', related.map((r) => ({ reporterId: r.reporterId, createdAt: r.createdAt.getTime(), tier: r.tier as never })), Date.now());
    if (tier !== created.tier) await prisma.incident.updateMany({ where: { id: { in: related.map((r) => r.id) }, tier: 'UNVERIFIED' }, data: { tier } });
    res.status(201).json({ id: created.id, tier });
  });

  // ---------- Saved commutes and alarms ----------
  api.get('/commutes', authenticate, async (req, res) => {
    res.json({ commutes: await prisma.savedCommute.findMany({ where: { userId: req.user!.id }, orderBy: { createdAt: 'asc' } }) });
  });

  api.post('/commutes', authenticate, async (req, res) => {
    const b = req.body ?? {};
    const route = sim.getRoute(str(b.routeId));
    const from = route?.stops.find((s) => s.id === b.fromStopId);
    const to = route?.stops.find((s) => s.id === b.toStopId);
    if (!route || !from || !to) return res.status(400).json({ error: 'Valid routeId, fromStopId and toStopId are required' });
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(str(b.departTime, 5))) return res.status(400).json({ error: 'departTime must be HH:MM (24h)' });
    const lead = Number.isInteger(b.alarmLeadMin) ? Math.min(60, Math.max(1, b.alarmLeadMin)) : 10;
    const c = await prisma.savedCommute.create({
      data: {
        userId: req.user!.id, label: str(b.label, 60) || `${from.name} to ${to.name}`, routeId: route.id,
        fromStopId: from.id, toStopId: to.id, departTime: str(b.departTime, 5), alarmEnabled: !!b.alarmEnabled, alarmLeadMin: lead,
      },
    });
    res.status(201).json({ commute: c });
  });

  api.patch('/commutes/:id', authenticate, async (req, res) => {
    const own = await prisma.savedCommute.findFirst({ where: { id: req.params.id, userId: req.user!.id } });
    if (!own) return res.status(404).json({ error: 'Commute not found' });
    const data: { alarmEnabled?: boolean; alarmLeadMin?: number } = {};
    if (typeof req.body?.alarmEnabled === 'boolean') data.alarmEnabled = req.body.alarmEnabled;
    if (Number.isInteger(req.body?.alarmLeadMin)) data.alarmLeadMin = Math.min(60, Math.max(1, req.body.alarmLeadMin));
    res.json({ commute: await prisma.savedCommute.update({ where: { id: own.id }, data }) });
  });

  api.delete('/commutes/:id', authenticate, async (req, res) => {
    const r = await prisma.savedCommute.deleteMany({ where: { id: req.params.id, userId: req.user!.id } });
    if (r.count === 0) return res.status(404).json({ error: 'Commute not found' });
    res.status(204).end();
  });

  // ---------- Messages to the owner (queries and complaints) ----------
  api.post('/tickets', authenticate, async (req, res) => {
    const v = validateTicket(req.body ?? {});
    if (!v.ok) return res.status(400).json({ error: v.error });
    const recent = await prisma.ticket.count({ where: { userId: req.user!.id, createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } } });
    if (recent >= 10) return res.status(429).json({ error: 'You have sent many messages today. Please wait for a reply.' });
    const ticket = await prisma.ticket.create({ data: { userId: req.user!.id, kind: v.kind, subject: v.subject, message: v.message } });
    res.status(201).json({ ticket });
  });

  api.get('/tickets', authenticate, async (req, res) => {
    res.json({ tickets: await prisma.ticket.findMany({ where: { userId: req.user!.id }, orderBy: { createdAt: 'desc' }, take: 50 }) });
  });

  // ---------- Admin / transit authority ----------
  const ops = [authenticate, requireRole(...OPS)] as const;
  const adminOnly = [authenticate, requireRole('ADMIN')] as const;

  api.get('/admin/fleet', ...ops, (_req, res) => res.json({ buses: sim.snapshot(Date.now()) }));

  api.get('/admin/analytics', ...ops, async (_req, res) => {
    const live = sim.snapshot(Date.now());
    const avg = live.length ? Math.round(live.reduce((s, b) => s + b.occupancyPct, 0) / live.length) : 0;
    const [pendingReviews, openIncidents, openTickets] = await Promise.all([
      prisma.review.count({ where: { status: 'PENDING' } }),
      prisma.incident.count({ where: { resolved: false } }),
      prisma.ticket.count({ where: { status: 'OPEN' } }),
    ]);
    res.json({
      busesTracked: live.length, avgOccupancyPct: avg, crowdedBuses: live.filter((b) => b.occupancyPct >= 85).length,
      pendingReviews, openIncidents, openTickets, source: 'SIMULATED_TELEMETRY',
    });
  });

  api.get('/admin/reviews', ...ops, async (_req, res) => {
    res.json({ reviews: await prisma.review.findMany({ where: { status: 'PENDING' }, include: { bus: { select: { plate: true } } }, orderBy: { createdAt: 'asc' }, take: 100 }) });
  });

  api.post('/admin/reviews/:id/moderate', ...ops, async (req, res) => {
    const decision = req.body?.decision;
    if (decision !== 'APPROVED' && decision !== 'REJECTED') return res.status(400).json({ error: 'decision must be APPROVED or REJECTED' });
    const r = await prisma.review.findUnique({ where: { id: req.params.id } });
    if (!r) return res.status(404).json({ error: 'Review not found' });
    await prisma.review.update({ where: { id: r.id }, data: { status: decision } });
    await audit(req.user!, `REVIEW_${decision}`, 'Review', r.id);
    await refreshVci();
    res.json({ ok: true });
  });

  api.get('/admin/incidents', ...ops, async (_req, res) => {
    const rows = await prisma.incident.findMany({
      where: { resolved: false },
      include: { bus: { select: { plate: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json({ incidents: rows.map((i) => ({ id: i.id, plate: i.bus.plate, type: i.type, description: i.description, tier: i.tier, createdAt: i.createdAt })) });
  });

  api.get('/admin/routes', ...ops, async (_req, res) => {
    const rows = await prisma.route.findMany({ include: { stops: { orderBy: { seq: 'asc' } } }, orderBy: { code: 'asc' } });
    res.json({ routes: rows });
  });

  api.patch('/admin/routes/:id', ...adminOnly, async (req, res) => {
    const route = await prisma.route.findUnique({ where: { id: req.params.id } });
    if (!route) return res.status(404).json({ error: 'Route not found' });
    if (typeof req.body?.active !== 'boolean') return res.status(400).json({ error: 'active must be true or false' });
    const updated = await prisma.route.update({ where: { id: route.id }, data: { active: req.body.active } });
    await audit(req.user!, updated.active ? 'ROUTE_ACTIVATED' : 'ROUTE_DEACTIVATED', 'Route', route.id, route.code);
    await onFleetChanged();
    res.json({ route: updated });
  });

  api.get('/admin/tickets', ...adminOnly, async (req, res) => {
    const status = typeof req.query.status === 'string' && (TICKET_STATUSES as readonly string[]).includes(req.query.status) ? req.query.status : undefined;
    const rows = await prisma.ticket.findMany({
      where: status ? { status } : undefined,
      include: { user: { select: { name: true, email: true } } },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    res.json({ tickets: rows });
  });

  api.post('/admin/tickets/:id/reply', ...adminOnly, async (req, res) => {
    const reply = str(req.body?.reply, 2000);
    if (reply.length < 2) return res.status(400).json({ error: 'Write a reply first' });
    const t = await prisma.ticket.findUnique({ where: { id: req.params.id } });
    if (!t) return res.status(404).json({ error: 'Message not found' });
    const updated = await prisma.ticket.update({ where: { id: t.id }, data: { reply, status: 'ANSWERED', repliedAt: new Date() } });
    await audit(req.user!, 'TICKET_REPLIED', 'Ticket', t.id, t.subject);
    res.json({ ticket: updated });
  });

  api.patch('/admin/tickets/:id', ...adminOnly, async (req, res) => {
    const status = req.body?.status;
    if (typeof status !== 'string' || !(TICKET_STATUSES as readonly string[]).includes(status)) return res.status(400).json({ error: 'Invalid status' });
    const t = await prisma.ticket.findUnique({ where: { id: req.params.id } });
    if (!t) return res.status(404).json({ error: 'Message not found' });
    const updated = await prisma.ticket.update({ where: { id: t.id }, data: { status } });
    await audit(req.user!, `TICKET_${status}`, 'Ticket', t.id, t.subject);
    res.json({ ticket: updated });
  });

  api.post('/admin/incidents/:id/resolve', ...ops, async (req, res) => {
    const i = await prisma.incident.findUnique({ where: { id: req.params.id } });
    if (!i) return res.status(404).json({ error: 'Incident not found' });
    await prisma.incident.update({ where: { id: i.id }, data: { resolved: true } });
    await audit(req.user!, 'INCIDENT_RESOLVED', 'Incident', i.id);
    res.json({ ok: true });
  });

  api.post('/admin/incidents/:id/confirm', ...ops, async (req, res) => {
    const i = await prisma.incident.findUnique({ where: { id: req.params.id } });
    if (!i) return res.status(404).json({ error: 'Incident not found' });
    await prisma.incident.update({ where: { id: i.id }, data: { tier: 'OFFICIAL_CONFIRMED' } });
    await audit(req.user!, 'INCIDENT_CONFIRMED', 'Incident', i.id);
    res.json({ ok: true });
  });

  api.get('/admin/audit', ...ops, async (_req, res) => {
    res.json({ logs: await prisma.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 100 }) });
  });

  // Bus and route management (ADMIN only)
  api.get('/admin/buses', ...adminOnly, async (_req, res) => res.json({ buses: await prisma.bus.findMany({ orderBy: { plate: 'asc' } }) }));

  api.post('/admin/buses', ...adminOnly, async (req, res) => {
    const b = req.body ?? {};
    const plate = str(b.plate, 20).toUpperCase();
    if (!plate || !(await prisma.route.findUnique({ where: { id: str(b.routeId) } }))) return res.status(400).json({ error: 'plate and a valid routeId are required' });
    if (await prisma.bus.findUnique({ where: { plate } })) return res.status(409).json({ error: 'Plate already exists' });
    const num = (v: unknown, d: number, lo: number, hi: number) => (Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Number(v))) : d);
    const bus = await prisma.bus.create({
      data: {
        plate, routeId: str(b.routeId), hasAC: !!b.hasAC, seatCapacity: Math.round(num(b.seatCapacity, 40, 1, 100)),
        standingCapacity: Math.round(num(b.standingCapacity, 30, 0, 100)), baseSpeedKmh: num(b.baseSpeedKmh, 24, 5, 60),
      },
    });
    await audit(req.user!, 'BUS_CREATED', 'Bus', bus.id, plate);
    await onFleetChanged();
    res.status(201).json({ bus });
  });

  api.patch('/admin/buses/:id', ...adminOnly, async (req, res) => {
    const bus = await prisma.bus.findUnique({ where: { id: req.params.id } });
    if (!bus) return res.status(404).json({ error: 'Bus not found' });
    const data: { active?: boolean; hasAC?: boolean } = {};
    if (typeof req.body?.active === 'boolean') data.active = req.body.active;
    if (typeof req.body?.hasAC === 'boolean') data.hasAC = req.body.hasAC;
    const updated = await prisma.bus.update({ where: { id: bus.id }, data });
    await audit(req.user!, 'BUS_UPDATED', 'Bus', bus.id, JSON.stringify(data));
    await onFleetChanged();
    res.json({ bus: updated });
  });

  api.patch('/admin/routes/:id/stops/reorder', ...adminOnly, async (req, res) => {
    const ids: unknown = req.body?.stopIds;
    const stops = await prisma.stop.findMany({ where: { routeId: req.params.id } });
    if (!Array.isArray(ids) || ids.length !== stops.length || new Set(ids).size !== ids.length || !ids.every((id) => stops.some((s) => s.id === id))) {
      return res.status(400).json({ error: 'stopIds must list every stop of the route exactly once' });
    }
    await prisma.$transaction(ids.map((id: string, i: number) => prisma.stop.update({ where: { id }, data: { seq: i } })));
    await audit(req.user!, 'STOPS_REORDERED', 'Route', req.params.id);
    await onFleetChanged();
    res.json({ ok: true });
  });

  api.post('/admin/routes', ...adminOnly, async (req, res) => {
    const code = str(req.body?.code, 10).toUpperCase();
    const name = str(req.body?.name, 120);
    const stops: unknown = req.body?.stops;
    if (!code || !name || !Array.isArray(stops) || stops.length < 2) return res.status(400).json({ error: 'code, name and at least 2 stops are required' });
    const clean = stops.map((s: { name?: unknown; lat?: unknown; lng?: unknown }) => ({ name: str(s?.name, 80), lat: Number(s?.lat), lng: Number(s?.lng) }));
    if (clean.some((s) => !s.name || !Number.isFinite(s.lat) || !Number.isFinite(s.lng) || Math.abs(s.lat) > 90 || Math.abs(s.lng) > 180)) {
      return res.status(400).json({ error: 'Each stop needs a name and valid lat/lng' });
    }
    if (await prisma.route.findUnique({ where: { code } })) return res.status(409).json({ error: 'Route code already exists' });
    const route = await prisma.route.create({ data: { code, name, stops: { create: clean.map((s, i) => ({ ...s, seq: i })) } } });
    await audit(req.user!, 'ROUTE_CREATED', 'Route', route.id, code);
    await onFleetChanged();
    res.status(201).json({ route });
  });

  async function refreshVci() {
    const approved = await prisma.review.findMany({ where: { status: 'APPROVED' } });
    const byBus = new Map<string, typeof approved>();
    for (const r of approved) byBus.set(r.busId, [...(byBus.get(r.busId) ?? []), r]);
    const m = new Map<string, number>();
    for (const [busId, list] of byBus) m.set(busId, computeVci(list.map((r) => Object.fromEntries(RATING_KEYS.map((k) => [k, r[k]])) as never), DEFAULT_VCI).vci);
    sim.setVehicleConditionIndex(m);
  }
  void refreshVci();

  return api;
}

export { loadFleetDefs };
export type { Request, Response };
