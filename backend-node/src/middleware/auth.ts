import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

type JwtPayload = { sub?: string; type?: string; [k: string]: unknown };
type AuthRequest = Request & { user?: JwtPayload };

export function authRequired(req: AuthRequest, res: Response, next: NextFunction) {
  const auth = (req.headers.authorization || '').toString();
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Token JWT mancante o non valido' });
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET_KEY || 'super-secret-key-temporaneo') as JwtPayload;
    req.user = payload;
    next();
  } catch (e) {
    return res.status(401).json({ error: 'Token JWT non valido' });
  }
}

export function issueTokens(identity: string) {
  const secret = process.env.JWT_SECRET_KEY || 'super-secret-key-temporaneo';
  const accessToken = jwt.sign({ sub: identity } as JwtPayload, secret, { expiresIn: '24h' });
  const refreshToken = jwt.sign({ sub: identity, type: 'refresh' } as JwtPayload, secret, { expiresIn: '30d' });
  return { accessToken, refreshToken };
}

