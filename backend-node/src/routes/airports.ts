import express, { Request, Response, Router } from 'express';
import { query } from '../db';
import { authRequired } from '../middleware/auth';

export const airportsRouter: Router = express.Router();

// authRequired augments req with a user payload
type JwtUser = { sub?: string };
type AuthRequest = Request & { user?: JwtUser };

async function requireAdmin(req: AuthRequest): Promise<boolean> {
  const email = (req.user?.sub || '').trim();
  const r = await query(
    'SELECT id FROM "Passenger" WHERE LOWER(email)=LOWER($1) AND "isAdmin"=true',
    [email]
  );
  return r.rowCount > 0;
}

// GET /airports
airportsRouter.get('/airports', async (_req: Request, res: Response) => {
  try {
    const r = await query(
      'SELECT a.id, a.name, a."idCity", c.name as "cityName" FROM "Airport" a JOIN "City" c ON c.id = a."idCity"'
    );
    return res.json(r.rows);
  } catch (e: any) {
    return res.status(500).json({ error: e.message });
  }
});

// POST /airports
airportsRouter.post('/airports', authRequired as any, async (req: AuthRequest, res: Response) => {
  try {
    // Verifica che l'utente sia admin
    if (!(await requireAdmin(req)))
      return res.status(403).json({ error: 'Accesso negato: privilegi admin richiesti' });
    
    const { name, idCity } = (req.body || {}) as { name?: string; idCity?: number };
    if (!name || !idCity) return res.status(400).json({ error: 'Campi name e idCity obbligatori' });
    const city = await query('SELECT id, name FROM "City" WHERE id=$1', [idCity]);
    if (!city.rowCount) return res.status(404).json({ error: 'La città specificata non esiste' });
    const ins = await query(
      'INSERT INTO "Airport" (name, "idCity") VALUES ($1,$2) RETURNING id, name, "idCity"',
      [name, idCity]
    );
    const row = ins.rows[0];
    return res.status(201).json({ id: row.id, name: row.name, idCity: row.idCity, cityName: city.rows[0].name });
  } catch (e: any) {
    return res.status(500).json({ error: e.message });
  }
});

// GET /cities/:cityId/airports
airportsRouter.get('/cities/:cityId/airports', async (req: Request, res: Response) => {
  try {
    const { cityId } = req.params as { cityId: string };
    const city = await query('SELECT id, name FROM "City" WHERE id=$1', [cityId]);
    if (!city.rowCount) return res.status(404).json({ error: 'La città specificata non esiste' });
    const r = await query('SELECT id, name, "idCity" FROM "Airport" WHERE "idCity"=$1', [cityId]);
    const rows = r.rows.map((a: any) => ({ ...a, cityName: city.rows[0].name }));
    return res.json(rows);
  } catch (e: any) {
    return res.status(500).json({ error: e.message });
  }
});
