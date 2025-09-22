import express, { Request, Response, Router } from 'express';
import { query } from '../db';
import { authRequired } from '../middleware/auth';

// authRequired augments req with a user payload
type JwtUser = { sub?: string };
type AuthRequest = Request & { user?: JwtUser };

export const cityRouter: Router = express.Router();

async function requireAdmin(req: AuthRequest): Promise<boolean> {
  const email = (req.user?.sub || '').trim();
  const r = await query(
    'SELECT id FROM "Passenger" WHERE LOWER(email)=LOWER($1) AND "isAdmin"=true',
    [email]
  );
  return r.rowCount > 0;
}

// GET /public/cities
cityRouter.get('/public/cities', async (req: Request, res: Response) => {
  try {
    const search = (req.query.search || '').toString().trim();
    let r: any;
    if (search) {
      r = await query('SELECT id, name FROM "City" WHERE LOWER(name) LIKE LOWER($1) ORDER BY name', ['%' + search + '%']);
    } else {
      r = await query('SELECT id, name FROM "City" ORDER BY name');
    }
    const results: { id: number; name: string; airportName: string | null }[] = [];
    for (const c of r.rows) {
      const ap = await query('SELECT name FROM "Airport" WHERE "idCity"=$1 ORDER BY id ASC LIMIT 1', [c.id]);
      results.push({ id: c.id, name: c.name, airportName: ap.rowCount ? ap.rows[0].name : null });
    }
    return res.json(results);
  } catch (e: any) {
    return res.status(500).json({ error: 'Errore nel recupero delle città: ' + e.message });
  }
});

// GET /cities
cityRouter.get('/cities', authRequired as any, async (req: AuthRequest, res: Response) => {
  try {
    if (!(await requireAdmin(req)))
      return res.status(403).json({ error: 'Accesso negato: privilegi admin richiesti' });

    const search = (req.query.search || '').toString().trim();
    const where = search ? 'WHERE LOWER(name) LIKE LOWER($1)' : '';
    const params = search ? ['%' + search + '%'] : [];
    const r: any = await query(`SELECT id, name FROM "City" ${where}`, params);
    const results: { id: number; name: string; code: string; airportName: string | null }[] = [];
    for (const c of r.rows) {
      const ap = await query('SELECT name FROM "Airport" WHERE "idCity"=$1 ORDER BY id ASC LIMIT 1', [c.id]);
      results.push({ id: c.id, name: c.name, code: '', airportName: ap.rowCount ? ap.rows[0].name : null });
    }
    return res.json(results);
  } catch (e: any) {
    return res.status(500).json({ error: 'Errore nel recupero delle città: ' + e.message });
  }
});

// POST /cities
cityRouter.post('/cities', authRequired as any, async (req: AuthRequest, res: Response) => {
  try {
    if (!(await requireAdmin(req)))
      return res.status(403).json({ error: 'Accesso negato: privilegi admin richiesti' });

    const { name } = (req.body || {}) as { name?: string };
    if (!name) return res.status(400).json({ error: 'Il campo name è obbligatorio' });
    const exists = await query('SELECT 1 FROM "City" WHERE name=$1', [name]);
    if (exists.rowCount) return res.status(400).json({ error: 'Una città con questo nome esiste già' });
    const ins = await query('INSERT INTO "City" (name) VALUES ($1) RETURNING id, name', [name]);
    return res.status(201).json(ins.rows[0]);
  } catch (e: any) {
    return res.status(500).json({ error: e.message });
  }
});
