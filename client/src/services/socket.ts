import { io, Socket } from 'socket.io-client';
import type { Bus } from './api';

let socket: Socket | null = null;

export function getSocket(): Socket {
  if (!socket) {
    const url = (import.meta.env.VITE_API_URL as string | undefined) || undefined;
    socket = io(url ?? '/', { transports: ['websocket', 'polling'] });
  }
  return socket;
}

export type TelemetryHandler = (p: { buses: Bus[]; ts: number }) => void;

export function subscribeTelemetry(routeId: string, handler: TelemetryHandler): () => void {
  const s = getSocket();
  const join = () => s.emit('subscribe', routeId);
  s.on('telemetry', handler);
  s.on('connect', join);
  if (s.connected) join();
  return () => {
    s.off('telemetry', handler);
    s.off('connect', join);
  };
}
