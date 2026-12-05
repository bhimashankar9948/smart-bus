import { randomBytes } from 'crypto';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { DEMO_PASSWORD, RETIRED_DEMO_EMAILS, SEED_BUSES, SEED_ROUTES, SEED_USERS } from '../data/seed-data';
import { BusDef, RouteDef } from '../types';

export const prisma = new PrismaClient();

/**
 * Adds any seed route or bus that is missing (matched by route code / bus plate).
 * Existing rows are never changed, so this is safe to run on every start and
 * also brings older databases up to date with newly added routes.
 */
export async function ensureSeedFleet(): Promise<void> {
  for (const r of SEED_ROUTES) {
    if (await prisma.route.findUnique({ where: { code: r.code } })) continue;
    await prisma.route.create({
      data: {
        id: r.id,
        code: r.code,
        name: r.name,
        color: r.color,
        stops: { create: r.stops.map((s, i) => ({ id: s.id, name: s.name, lat: s.lat, lng: s.lng, seq: i })) },
      },
    });
  }
  for (const b of SEED_BUSES) {
    if (await prisma.bus.findUnique({ where: { plate: b.plate } })) continue;
    const seedRoute = SEED_ROUTES.find((r) => r.id === b.routeId);
    const route = seedRoute ? await prisma.route.findUnique({ where: { code: seedRoute.code } }) : null;
    if (!route) continue;
    await prisma.bus.create({ data: { ...b, routeId: route.id } });
  }
}

/**
 * Account policy:
 *  - everyone else is a STUDENT (public sign-up and the demo student);
 *  - the only ADMIN is the owner, taken from ADMIN_EMAIL / ADMIN_PASSWORD in the environment;
 *  - old public demo staff accounts are disabled if they still use the public demo password.
 */
export async function ensureAccounts(): Promise<void> {
  const demoHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  for (const u of SEED_USERS) {
    if (await prisma.user.findUnique({ where: { email: u.email } })) continue;
    await prisma.user.create({ data: { email: u.email, name: u.name, role: 'STUDENT', passwordHash: demoHash } });
  }

  for (const email of RETIRED_DEMO_EMAILS) {
    const u = await prisma.user.findUnique({ where: { email } });
    if (!u) continue;
    if (await bcrypt.compare(DEMO_PASSWORD, u.passwordHash)) {
      await prisma.user.update({
        where: { id: u.id },
        data: { role: 'STUDENT', assignedBusId: null, passwordHash: await bcrypt.hash(randomBytes(24).toString('hex'), 10) },
      });
      console.log(`Disabled public demo account ${email}`);
    }
  }

  const adminEmail = (process.env.ADMIN_EMAIL ?? '').trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD ?? '';
  if (!adminEmail || adminPassword.length < 8) {
    console.warn('ADMIN_EMAIL / ADMIN_PASSWORD (8+ characters) are not set in server/.env: nobody can open the Command Center yet.');
    return;
  }
  const passwordHash = await bcrypt.hash(adminPassword, 10);
  await prisma.user.upsert({
    where: { email: adminEmail },
    update: { role: 'ADMIN', passwordHash, assignedBusId: null },
    create: { email: adminEmail, name: 'Owner', role: 'ADMIN', passwordHash },
  });
  const demoted = await prisma.user.updateMany({
    where: { role: { in: ['ADMIN', 'TRANSIT_AUTHORITY'] }, NOT: { email: adminEmail } },
    data: { role: 'STUDENT' },
  });
  if (demoted.count) console.log(`Removed admin rights from ${demoted.count} other account(s). Only ${adminEmail} is admin.`);
  console.log(`Admin account ready: ${adminEmail}`);
}

export async function loadFleetDefs(): Promise<{ routes: RouteDef[]; buses: BusDef[] }> {
  const routes = await prisma.route.findMany({ where: { active: true }, include: { stops: { orderBy: { seq: 'asc' } } } });
  const buses = await prisma.bus.findMany({ where: { active: true } });
  return {
    routes: routes.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      color: r.color,
      stops: r.stops.map((s) => ({ id: s.id, name: s.name, lat: s.lat, lng: s.lng })),
    })),
    buses: buses.map((b) => ({
      id: b.id,
      plate: b.plate,
      routeId: b.routeId,
      hasAC: b.hasAC,
      seatCapacity: b.seatCapacity,
      standingCapacity: b.standingCapacity,
      baseSpeedKmh: b.baseSpeedKmh,
      occupancyBias: b.occupancyBias,
    })),
  };
}

export async function audit(actor: { id?: string; email: string }, action: string, entity: string, entityId?: string, detail = '') {
  await prisma.auditLog.create({ data: { actorId: actor.id ?? null, actorEmail: actor.email, action, entity, entityId, detail } });
}
