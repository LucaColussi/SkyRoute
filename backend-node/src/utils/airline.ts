import { Request, Response } from 'express';
import { query } from '../db.ts';

export async function getAirlineByEmail(email?: string | null) {
  const r = await query('SELECT id, name, "iataCode", "icaoCode", country, email, "requestStatus" FROM "Airline" WHERE email=$1', [email]);
  return r.rows[0] || null;
}

export async function ensureAirlineAccepted(req: Request & { user?: { sub?: string } }, res: Response) {
  const email = req.user?.sub;
  const airline = await getAirlineByEmail(email);
  if (!airline) return { ok: false, res: res.status(403).json({ error: 'Accesso non autorizzato' }) };
  if (airline.requestStatus !== 'accepted') {
    return { ok: false, res: res.status(403).json({ error: 'La tua richiesta di registrazione non è stata ancora approvata' }) };
  }
  return { ok: true, airline } as const;
}

