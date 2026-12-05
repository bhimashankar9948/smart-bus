import { Server } from 'socket.io';
import { FleetSimulator } from '../services/simulator';

const BROADCAST_MS = 2500;

/**
 * Clients join a room per route ("route:<id>") or "all". Each room receives
 * a telemetry snapshot every 2.5 seconds. Stale telemetry is detected on the
 * client when more than 30 seconds pass without an update.
 */
export function attachSockets(io: Server, sim: FleetSimulator): void {
  io.on('connection', (socket) => {
    socket.on('subscribe', (routeId: unknown) => {
      for (const room of socket.rooms) if (room !== socket.id) socket.leave(room);
      socket.join(typeof routeId === 'string' && routeId && routeId !== 'all' ? `route:${routeId.slice(0, 64)}` : 'all');
    });
    socket.join('all');
  });

  setInterval(() => {
    const now = Date.now();
    const all = sim.snapshot(now);
    io.to('all').emit('telemetry', { buses: all, ts: now });
    for (const route of sim.getRoutes()) {
      const room = `route:${route.id}`;
      if (io.sockets.adapter.rooms.get(room)?.size) {
        io.to(room).emit('telemetry', { buses: all.filter((b) => b.routeId === route.id), ts: now });
      }
    }
  }, BROADCAST_MS).unref();
}
