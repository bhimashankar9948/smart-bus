import 'dotenv/config';
import http from 'http';
import express, { NextFunction, Request, Response } from 'express';
import cors from 'cors';
import { Server as IoServer } from 'socket.io';
import { buildApi } from './controllers/api';
import { ensureAccounts, ensureSeedFleet, loadFleetDefs, prisma } from './services/db';
import { FleetSimulator } from './services/simulator';
import { attachSockets } from './sockets/live';
import { openApiSpec } from './docs/openapi';
import { getJwtSecret } from './middleware/auth';

const isProd = process.env.NODE_ENV === 'production';
const PORT = Number(process.env.PORT ?? 5000);
const TICK_MS = 2500;

async function main() {
  getJwtSecret(); // fail fast in production when the secret is missing
  await ensureSeedFleet();
  await ensureAccounts();

  const defs = await loadFleetDefs();
  const sim = new FleetSimulator(defs.routes, defs.buses);
  const resync = async () => {
    const d = await loadFleetDefs();
    sim.sync(d.routes, d.buses);
  };

  const origins = (process.env.ALLOWED_ORIGINS ?? process.env.CLIENT_URL ?? 'http://localhost:5173').split(',').map((s) => s.trim()).filter(Boolean);
  const app = express();
  app.disable('x-powered-by');
  app.use(cors({ origin: origins, credentials: false }));
  app.use(express.json({ limit: '512kb' }));

  app.get('/api/health', (_req, res) => res.json({ status: 'ok', service: 'smart-bus', time: new Date().toISOString() }));
  app.get('/api/health/live', (_req, res) => res.json({ status: 'live' }));
  app.get('/api/health/ready', async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({ status: 'ready', buses: sim.snapshot(Date.now()).length });
    } catch {
      res.status(503).json({ status: 'not_ready' });
    }
  });
  app.get('/api/docs/openapi.json', (_req, res) => res.json(openApiSpec));
  app.use('/api', buildApi(sim, resync));

  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  app.use((err: Error & { status?: number; type?: string }, _req: Request, res: Response, _next: NextFunction) => {
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Request body too large' });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Malformed JSON' });
    if (!isProd) console.error(err);
    else console.error('Unhandled error:', err.message);
    res.status(err.status && err.status < 500 ? err.status : 500).json({ error: isProd ? 'Internal server error' : err.message });
  });

  const server = http.createServer(app);
  const io = new IoServer(server, { cors: { origin: origins } });
  attachSockets(io, sim);

  let last = Date.now();
  setInterval(() => {
    const now = Date.now();
    sim.tick(Math.min(10, (now - last) / 1000), now);
    last = now;
  }, TICK_MS).unref();

  server.listen(PORT, () => console.log(`Smart Bus API listening on :${PORT} (${isProd ? 'production' : 'development'})`));

  const shutdown = async () => {
    io.close();
    server.close();
    await prisma.$disconnect();
    process.exit(0);
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((e) => {
  console.error('Fatal startup error:', e instanceof Error ? e.message : e);
  process.exit(1);
});
