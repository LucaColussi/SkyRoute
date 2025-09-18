import express, { Request, Response, Router } from 'express';
import { query } from '../db.ts';
import { authRequired } from '../middleware/auth.ts';
import { ensureAirlineAccepted } from '../utils/airline.ts';

export const airlineRoutesRouter: Router = express.Router();

// GET /airline/routes
airlineRoutesRouter.get('/airline/routes', authRequired as any, async (req: Request, res: Response) => {
  try {
    const { ok, airline, res: err }: any = await ensureAirlineAccepted(req, res);
    if (!ok) return err;
    const r = await query(
      'SELECT ar.id, r.id as "idRoute", c1.name as "departureCity", c2.name as "arrivalCity" FROM "AirlineRoute" ar JOIN "Route" r ON r.id=ar."idRoute" JOIN "City" c1 ON c1.id=r."departureCity" JOIN "City" c2 ON c2.id=r."arrivalCity" WHERE ar."idAirline"=$1',
      [airline.id]
    );
    return res.json(r.rows);
  } catch (e: any) {
    return res.status(500).json({ error: 'Errore nel recupero delle rotte: ' + e.message });
  }
});

// POST /airline/routes
airlineRoutesRouter.post('/airline/routes', authRequired as any, async (req: Request, res: Response) => {
  try {
    const { ok, airline, res: err }: any = await ensureAirlineAccepted(req, res);
    if (!ok) return err;
    const { idRoute, departureCityId, arrivalCityId } = (req.body || {}) as any;
    let routeId: number | null = idRoute || null;
    if (!routeId && (departureCityId == null || arrivalCityId == null)) {
      return res.status(400).json({ error: 'Devi specificare o idRoute o entrambi departureCityId e arrivalCityId' });
    }
    if (departureCityId != null && arrivalCityId != null && Number(departureCityId) === Number(arrivalCityId)) {
      return res.status(400).json({ error: 'Le città di partenza e arrivo devono essere diverse' });
    }
    if (routeId) {
      const route = await query('SELECT id, "departureCity","arrivalCity" FROM "Route" WHERE id=$1', [routeId]);
      if (!route.rowCount) {
        if (departureCityId != null && arrivalCityId != null) {
          const ins = await query('INSERT INTO "Route" ("departureCity","arrivalCity") VALUES ($1,$2) RETURNING id', [departureCityId, arrivalCityId]);
          routeId = ins.rows[0].id;
        } else {
          return res.status(404).json({ error: 'Rotta non trovata e mancano i dati per crearla' });
        }
      } else {
        if (route.rows[0].departureCity === route.rows[0].arrivalCity)
          return res.status(400).json({ error: 'La rotta selezionata non è valida: partenza e arrivo coincidono' });
      }
    } else {
      const dep = await query('SELECT id FROM "City" WHERE id=$1', [departureCityId]);
      const arr = await query('SELECT id FROM "City" WHERE id=$1', [arrivalCityId]);
      if (!dep.rowCount || !arr.rowCount) return res.status(404).json({ error: 'Città di partenza o arrivo non trovate' });
      const existing = await query('SELECT id FROM "Route" WHERE "departureCity"=$1 AND "arrivalCity"=$2', [departureCityId, arrivalCityId]);
      if (existing.rowCount) {
        routeId = existing.rows[0].id;
      } else {
        const ins = await query('INSERT INTO "Route" ("departureCity","arrivalCity") VALUES ($1,$2) RETURNING id', [departureCityId, arrivalCityId]);
        routeId = ins.rows[0].id;
      }
    }
    const already = await query('SELECT 1 FROM "AirlineRoute" WHERE "idAirline"=$1 AND "idRoute"=$2', [airline.id, routeId]);
    if (already.rowCount) return res.status(400).json({ error: 'Questa rotta è già associata alla tua compagnia aerea' });
    const insAR = await query('INSERT INTO "AirlineRoute" ("idAirline","idRoute") VALUES ($1,$2) RETURNING id', [airline.id, routeId]);
    const details = await query('SELECT c1.name as dep, c2.name as arr FROM "Route" r JOIN "City" c1 ON c1.id=r."departureCity" JOIN "City" c2 ON c2.id=r."arrivalCity" WHERE r.id=$1', [routeId]);
    return res.status(201).json({
      message: 'Rotta associata con successo',
      airlineRoute: {
        id: insAR.rows[0].id,
        idRoute: routeId,
        departureCity: details.rows[0].dep,
        arrivalCity: details.rows[0].arr,
      }
    });
  } catch (e: any) {
    return res.status(500).json({ error: "Errore nell'associazione della rotta: " + e.message });
  }
});

// DELETE /airline/routes/:airlineRouteId
airlineRoutesRouter.delete('/airline/routes/:airlineRouteId', authRequired as any, async (req: Request, res: Response) => {
  try {
    const { ok, airline, res: err }: any = await ensureAirlineAccepted(req, res);
    if (!ok) return err;
    const { airlineRouteId } = req.params as { airlineRouteId: string };
    const ar = await query('SELECT id, "idAirline","idRoute" FROM "AirlineRoute" WHERE id=$1', [airlineRouteId]);
    if (!ar.rowCount) return res.status(404).json({ error: 'Associazione non trovata' });
    if (ar.rows[0].idAirline !== airline.id) return res.status(403).json({ error: 'Non sei autorizzato a eliminare questa associazione' });
    const planes = await query('SELECT registration FROM "Airplane" WHERE "idAirline"=$1', [airline.id]);
    const regs: string[] = planes.rows.map((p: any) => p.registration);
    if (regs.length) {
      const flights = await query(`SELECT 1 FROM "Flight" WHERE "idRoute"=$1 AND "idAirplane" = ANY($2::text[]) LIMIT 1`, [ar.rows[0].idRoute, regs]);
      if (flights.rowCount) return res.status(400).json({ error: "Non è possibile eliminare l'associazione perché ci sono voli che utilizzano questa rotta" });
    }
    await query('DELETE FROM "AirlineRoute" WHERE id=$1', [airlineRouteId]);
    return res.json({ message: 'Associazione eliminata con successo' });
  } catch (e: any) {
    return res.status(500).json({ error: "Errore nell'eliminazione dell'associazione: " + e.message });
  }
});
