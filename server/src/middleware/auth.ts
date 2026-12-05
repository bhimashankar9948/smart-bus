import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { ROLES, Role } from '../types';

export interface AuthUser {
  id: string;
  email: string;
  role: Role;
  assignedBusId: string | null;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function getJwtSecret(): string {
  const s = process.env.JWT_SECRET;
  if (!s || s.length < 16) {
    if (process.env.NODE_ENV === 'production') throw new Error('JWT_SECRET must be set (16+ characters) in production');
    return 'dev-only-insecure-secret-do-not-use';
  }
  return s;
}

export function signToken(user: AuthUser): string {
  return jwt.sign(user, getJwtSecret(), { expiresIn: (process.env.JWT_EXPIRES_IN ?? '7d') as jwt.SignOptions['expiresIn'] });
}

export function verifyToken(token: string): AuthUser | null {
  try {
    const p = jwt.verify(token, getJwtSecret()) as Partial<AuthUser>;
    if (!p.id || !p.email || !p.role || !(ROLES as readonly string[]).includes(p.role)) return null;
    return { id: p.id, email: p.email, role: p.role, assignedBusId: p.assignedBusId ?? null };
  } catch {
    return null;
  }
}

export function authenticate(req: Request, res: Response, next: NextFunction) {
  const h = req.headers.authorization;
  const user = h?.startsWith('Bearer ') ? verifyToken(h.slice(7)) : null;
  if (!user) return res.status(401).json({ error: 'Authentication required' });
  req.user = user;
  next();
}

export function requireRole(...roles: Role[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) return res.status(401).json({ error: 'Authentication required' });
    if (!roles.includes(req.user.role)) return res.status(403).json({ error: 'You do not have permission for this action' });
    next();
  };
}
