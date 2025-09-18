import express, { Request, Response, Router } from 'express';
import { query } from '../db.ts';
import { authRequired } from '../middleware/auth.ts';
import { ensureAirlineAccepted } from '../utils/airline.ts';

export const flightRouter: Router = express.Router();

// GET /airline/flights -> list flights for current airline
flightRouter.get('/airline/flights', authRequired as any, async (req: Request, res: Response) => {
  try {
    const { ok, airline, res: err }: any = await ensureAirlineAccepted(req, res);
    if (!ok) return err;
    const planes = await query('SELECT registration FROM "Airplane" WHERE "idAirline"=$1', [airline.id]);
    const regs: string[] = planes.rows.map((r: any) => r.registration);
    if (!regs.length) return res.json([]);
    const flights = await query('SELECT * FROM "Flight" WHERE "idAirplane" = ANY($1::text[]) ORDER BY "departureRealTime" ASC', [regs]);
    const out: any[] = [];
    for (const f of flights.rows) {
      const route = await query(
        'SELECT r.*, cd.name as dep_name, ca.name as arr_name FROM "Route" r JOIN "City" cd ON cd.id=r."departureCity" JOIN "City" ca ON ca.id=r."arrivalCity" WHERE r.id=$1',
        [f.idRoute]
      );
      out.push({
        id: f.id,
        idRoute: f.idRoute,
        flightCode: f.flightCode,
        departureCity: route.rows[0]?.dep_name || null,
        arrivalCity: route.rows[0]?.arr_name || null,
        departureRealTime: f.departureRealTime ? new Date(f.departureRealTime).toISOString() : null,
        arrivalRealTime: f.arrivalRealTime ? new Date(f.arrivalRealTime).toISOString() : null,
        idAirplane: f.idAirplane,
        economyPrice: f.economyPrice != null ? Number(f.economyPrice) : null,
        businessPrice: f.businessPrice != null ? Number(f.businessPrice) : 0,
        firstClassPrice: f.firstClassPrice != null ? Number(f.firstClassPrice) : 0,
      });
    }
    return res.json(out);
  } catch (e: any) {
    return res.status(500).json({ error: 'Errore nel recupero dei voli: ' + e.message });
  }
});

// GET previous flight code suggestion
flightRouter.get('/airline/routes/:routeId/previous-flight-code', authRequired as any, async (req: Request, res: Response) => {
  try {
    const { ok, airline, res: err }: any = await ensureAirlineAccepted(req, res);
    if (!ok) return err;
    const { routeId } = req.params as { routeId: string };
    const planes = await query('SELECT registration FROM "Airplane" WHERE "idAirline"=$1', [airline.id]);
    const regs: string[] = planes.rows.map((r: any) => r.registration);
    if (!regs.length) return res.json({ lastFlightCode: null, suggestedCode: '1', airlinePrefix: airline.iataCode });
    const r = await query('SELECT "flightCode" FROM "Flight" WHERE "idRoute"=$1 AND "idAirplane" = ANY($2::text[]) ORDER BY "flightCode" DESC LIMIT 1', [routeId, regs]);
    if (!r.rowCount) return res.json({ lastFlightCode: null, suggestedCode: '1', airlinePrefix: airline.iataCode });
    const last: string = r.rows[0].flightCode || '';
    const prefix: string = airline.iataCode || '';
    const numeric = last.slice(prefix.length);
    let suggested = '1';
    if (/^\d+$/.test(numeric)) {
      let n = parseInt(numeric, 10) + 1;
      if (n > 9999) n = 1;
      suggested = String(n).padStart(Math.min(numeric.length, 4), '0');
    }
    return res.json({ lastFlightCode: last, suggestedCode: suggested, airlinePrefix: prefix });
  } catch (e: any) {
    return res.status(500).json({ error: 'Errore nel recupero del codice volo precedente: ' + e.message });
  }
});

// PUT /airline/flights/:flightCode
flightRouter.put('/airline/flights/:flightCode', authRequired as any, async (req: Request, res: Response) => {
  try {
    const { ok, airline, res: err }: any = await ensureAirlineAccepted(req, res);
    if (!ok) return err;
    const { flightCode } = req.params as { flightCode: string };
    const found = await query('SELECT * FROM "Flight" WHERE "flightCode"=$1', [flightCode]);
    if (!found.rowCount) return res.status(404).json({ error: 'Volo non trovato' });
    const plane = await query('SELECT "idAirline" FROM "Airplane" WHERE registration=$1', [found.rows[0].idAirplane]);
    if (!plane.rowCount || plane.rows[0].idAirline !== airline.id) return res.status(403).json({ error: 'Non autorizzato a modificare questo volo' });
    const up = (req.body || {}) as any;
    if (up.idAirplane) {
      const own = await query('SELECT 1 FROM "Airplane" WHERE registration=$1 AND "idAirline"=$2', [up.idAirplane, airline.id]);
      if (!own.rowCount) return res.status(400).json({ error: 'Aereo non trovato o non appartenente alla compagnia' });
    }
    if (up.idRoute) {
      const assoc = await query('SELECT 1 FROM "AirlineRoute" WHERE "idAirline"=$1 AND "idRoute"=$2', [airline.id, up.idRoute]);
      if (!assoc.rowCount) return res.status(400).json({ error: 'Questa rotta non è associata alla tua compagnia aerea' });
    }
    const fields = ['departureRealTime','arrivalRealTime','departureTime','arrivalTime','idRoute','idAirplane','economyPrice','firstClassPrice','businessPrice'];
    const sets: string[] = [];
    const params: any[] = [];
    for (const f of fields) {
      if (up[f] !== undefined) { params.push(up[f]); sets.push(`"${f}"=$${params.length}`); }
    }
    if (!sets.length) return res.json({ message: 'Nessun aggiornamento richiesto' });
    params.push(flightCode);
    await query(`UPDATE "Flight" SET ${sets.join(', ')} WHERE "flightCode"=$${params.length}`, params);
    return res.json({ message: 'Volo aggiornato con successo' });
  } catch (e: any) {
    return res.status(500).json({ error: "Errore nell'aggiornamento del volo: " + e.message });
  }
});

// GET public flights (with filters)
flightRouter.get('/public/flights', async (req: Request, res: Response) => {
  try {
    const { departureCity, arrivalCity, minPrice, maxPrice, airlineCode } = req.query as any;
    let sql = 'SELECT f.* FROM "Flight" f';
    const params: any[] = [];
    if (departureCity || arrivalCity) {
      sql += ' JOIN "Route" r ON r.id=f."idRoute"';
      if (departureCity) {
        sql += ' JOIN "City" cd ON cd.id = r."departureCity"';
      }
      if (arrivalCity) {
        sql += ' JOIN "City" ca ON ca.id = r."arrivalCity"';
      }
    }
    const where: string[] = [];
    if (departureCity) { params.push('%' + departureCity + '%'); where.push(`LOWER(cd.name) LIKE LOWER($${params.length})`); }
    if (arrivalCity) { params.push('%' + arrivalCity + '%'); where.push(`LOWER(ca.name) LIKE LOWER($${params.length})`); }
    if (minPrice) { params.push(Number(minPrice)); where.push(`f."economyPrice" >= $${params.length}`); }
    if (maxPrice) { params.push(Number(maxPrice)); where.push(`f."economyPrice" <= $${params.length}`); }
    if (airlineCode) {
      const air = await query('SELECT id FROM "Airline" WHERE "iataCode"=$1', [airlineCode]);
      if (!air.rowCount) return res.json([]);
      const planes = await query('SELECT registration FROM "Airplane" WHERE "idAirline"=$1', [air.rows[0].id]);
      const regs = planes.rows.map((p: any) => p.registration);
      if (!regs.length) return res.json([]);
      params.push(regs);
      where.push(`f."idAirplane" = ANY($${params.length}::text[])`);
    }
    if (where.length) sql += ' WHERE ' + where.join(' AND ');
    const flights = await query(sql, params);
    const out: any[] = [];
    for (const f of flights.rows) {
      const route = await query('SELECT r.*, cd.name as dep_name, ca.name as arr_name FROM "Route" r JOIN "City" cd ON cd.id=r."departureCity" JOIN "City" ca ON ca.id=r."arrivalCity" WHERE r.id=$1', [f.idRoute]);
      const depAirport = await query('SELECT id, name FROM "Airport" WHERE "idCity"=$1 ORDER BY id ASC LIMIT 1', [route.rows[0]?.departureCity]);
      const arrAirport = await query('SELECT id, name FROM "Airport" WHERE "idCity"=$1 ORDER BY id ASC LIMIT 1', [route.rows[0]?.arrivalCity]);
      let airline: any = null;
      const plane = await query('SELECT "idAirline" FROM "Airplane" WHERE registration=$1', [f.idAirplane]);
      if (plane.rowCount) {
        const al = await query('SELECT name, "iataCode" FROM "Airline" WHERE id=$1', [plane.rows[0].idAirline]);
        if (al.rowCount) airline = { name: al.rows[0].name, iataCode: al.rows[0].iataCode };
      }
      out.push({
        id: f.id,
        flightCode: f.flightCode,
        departureRealTime: f.departureRealTime?.toISOString?.() || new Date(f.departureRealTime).toISOString(),
        arrivalRealTime: f.arrivalRealTime?.toISOString?.() || new Date(f.arrivalRealTime).toISOString(),
        departureTime: f.departureTime ? new Date(f.departureTime).toISOString() : null,
        arrivalTime: f.arrivalTime ? new Date(f.arrivalTime).toISOString() : null,
        departureCity: route.rows[0]?.dep_name || 'Non disponibile',
        arrivalCity: route.rows[0]?.arr_name || 'Non disponibile',
        departureAirportId: depAirport.rowCount ? depAirport.rows[0].id : null,
        arrivalAirportId: arrAirport.rowCount ? arrAirport.rows[0].id : null,
        departureAirportName: depAirport.rowCount ? depAirport.rows[0].name : null,
        arrivalAirportName: arrAirport.rowCount ? arrAirport.rows[0].name : null,
        economyPrice: f.economyPrice ? Number(f.economyPrice) : null,
        firstClassPrice: f.firstClassPrice ? Number(f.firstClassPrice) : null,
        businessPrice: f.businessPrice ? Number(f.businessPrice) : null,
        airline,
      });
    }
    return res.json(out);
  } catch (e: any) {
    return res.status(500).json({ error: 'Errore nel recupero dei voli: ' + e.message });
  }
});

// POST /airline/flights
flightRouter.post('/airline/flights', authRequired as any, async (req: Request, res: Response) => {
  try {
    const { ok, airline, res: err }: any = await ensureAirlineAccepted(req, res);
    if (!ok) return err;
    const data = (req.body || {}) as any;
    for (const f of ['flightCode','departureRealTime','arrivalRealTime','idRoute','idAirplane','economyPrice']) {
      if (data[f] == null) return res.status(400).json({ error: `Il campo ${f} è obbligatorio` });
    }
    const dup = await query('SELECT 1 FROM "Flight" WHERE "flightCode"=$1', [data.flightCode]);
    if (dup.rowCount) return res.status(400).json({ error: 'Codice di volo già esistente' });
    const plane = await query('SELECT registration, "idAirline" FROM "Airplane" WHERE registration=$1', [data.idAirplane]);
    if (!plane.rowCount || plane.rows[0].idAirline !== airline.id) return res.status(400).json({ error: 'Aereo non trovato o non appartenente alla compagnia' });
    const assoc = await query('SELECT 1 FROM "AirlineRoute" WHERE "idAirline"=$1 AND "idRoute"=$2', [airline.id, data.idRoute]);
    if (!assoc.rowCount) return res.status(400).json({ error: 'Questa rotta non è associata alla tua compagnia aerea. Aggiungi prima la rotta dalla scheda "Rotte".' });
    const ins = await query(
      'INSERT INTO "Flight" ("flightCode","departureRealTime","arrivalRealTime","departureTime","arrivalTime","idRoute","idAirplane","economyPrice","firstClassPrice","businessPrice") VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *',
      [
        data.flightCode,
        data.departureRealTime,
        data.arrivalRealTime,
        data.departureTime || null,
        data.arrivalTime || null,
        data.idRoute,
        data.idAirplane,
        data.economyPrice,
        data.firstClassPrice || null,
        data.businessPrice || null,
      ]
    );
    const f = ins.rows[0];
    const route = await query('SELECT * FROM "Route" WHERE id=$1', [f.idRoute]);
    const dep = await query('SELECT name FROM "City" WHERE id=$1', [route.rows[0].departureCity]);
    const arr = await query('SELECT name FROM "City" WHERE id=$1', [route.rows[0].arrivalCity]);
    return res.status(201).json({
      message: 'Volo aggiunto con successo',
      flight: {
        flightCode: f.flightCode,
        departureRealTime: new Date(f.departureRealTime).toISOString(),
        arrivalRealTime: new Date(f.arrivalRealTime).toISOString(),
        departureTime: f.departureTime ? new Date(f.departureTime).toISOString() : null,
        arrivalTime: f.arrivalTime ? new Date(f.arrivalTime).toISOString() : null,
        idRoute: f.idRoute,
        idAirplane: f.idAirplane,
        economyPrice: f.economyPrice ? Number(f.economyPrice) : null,
        firstClassPrice: f.firstClassPrice ? Number(f.firstClassPrice) : null,
        businessPrice: f.businessPrice ? Number(f.businessPrice) : null,
        departureCity: dep.rows[0].name,
        arrivalCity: arr.rows[0].name,
      }
    });
  } catch (e: any) {
    return res.status(500).json({ error: "Errore nell'aggiunta del volo: " + e.message });
  }
});

// DELETE /airline/flights/:flightCode
flightRouter.delete('/airline/flights/:flightCode', authRequired as any, async (req: Request, res: Response) => {
  try {
    const { ok, airline, res: err }: any = await ensureAirlineAccepted(req, res);
    if (!ok) return err;
    const { flightCode } = req.params as { flightCode: string };
    const f = await query('SELECT * FROM "Flight" WHERE "flightCode"=$1', [flightCode]);
    if (!f.rowCount) return res.status(404).json({ error: 'Volo non trovato' });
    const plane = await query('SELECT "idAirline" FROM "Airplane" WHERE registration=$1', [f.rows[0].idAirplane]);
    if (!plane.rowCount || plane.rows[0].idAirline !== airline.id) return res.status(403).json({ error: 'Non autorizzato a eliminare questo volo' });
    const hasTickets = await query('SELECT 1 FROM "Ticket" WHERE "idFlight"=$1 LIMIT 1', [f.rows[0].id]);
    if (hasTickets.rowCount) return res.status(400).json({ error: 'Impossibile eliminare: esistono biglietti associati a questo volo' });
    await query('DELETE FROM "FlightExtra" WHERE "idFlight"=$1', [f.rows[0].id]);
    await query('DELETE FROM "Flight" WHERE id=$1', [f.rows[0].id]);
    return res.json({ message: 'Volo eliminato con successo' });
  } catch (e: any) {
    return res.status(500).json({ error: "Errore nell'eliminazione del volo: " + e.message });
  }
});

// GET /public/flights/id/:flightId
flightRouter.get('/public/flights/id/:flightId', async (req: Request, res: Response) => {
  try {
    const { flightId } = req.params as { flightId: string };
    const r = await query('SELECT * FROM "Flight" WHERE id=$1', [flightId]);
    if (!r.rowCount) return res.status(404).json({ error: 'Volo non trovato' });
    const f = r.rows[0];
    const route = await query('SELECT r.*, cd.name as dep_name, ca.name as arr_name FROM "Route" r JOIN "City" cd ON cd.id=r."departureCity" JOIN "City" ca ON ca.id=r."arrivalCity" WHERE r.id=$1', [f.idRoute]);
    const depAirport = await query('SELECT id, name FROM "Airport" WHERE "idCity"=$1 ORDER BY id ASC LIMIT 1', [route.rows[0]?.departureCity]);
    const arrAirport = await query('SELECT id, name FROM "Airport" WHERE "idCity"=$1 ORDER BY id ASC LIMIT 1', [route.rows[0]?.arrivalCity]);
    const plane = await query('SELECT "idAirline" FROM "Airplane" WHERE registration=$1', [f.idAirplane]);
    let airline: any = null;
    if (plane.rowCount) {
      const ar = await query('SELECT name, "iataCode" FROM "Airline" WHERE id=$1', [plane.rows[0].idAirline]);
      airline = ar.rowCount ? { name: ar.rows[0].name, iataCode: ar.rows[0].iataCode } : null;
    }
    return res.json({
      id: f.id,
      flightCode: f.flightCode,
      departureRealTime: new Date(f.departureRealTime).toISOString(),
      arrivalRealTime: new Date(f.arrivalRealTime).toISOString(),
      departureTime: f.departureTime ? new Date(f.departureTime).toISOString() : null,
      arrivalTime: f.arrivalTime ? new Date(f.arrivalTime).toISOString() : null,
      departureCity: route.rows[0]?.dep_name || null,
      arrivalCity: route.rows[0]?.arr_name || null,
      departureAirportId: depAirport.rowCount ? depAirport.rows[0].id : null,
      arrivalAirportId: arrAirport.rowCount ? arrAirport.rows[0].id : null,
      departureAirportName: depAirport.rowCount ? depAirport.rows[0].name : null,
      arrivalAirportName: arrAirport.rowCount ? arrAirport.rows[0].name : null,
      route: {
        departureCityId: route.rows[0]?.departureCity || null,
        arrivalCityId: route.rows[0]?.arrivalCity || null,
        departureCityName: route.rows[0]?.dep_name || null,
        arrivalCityName: route.rows[0]?.arr_name || null,
        departureAirport: depAirport.rowCount ? depAirport.rows[0].id : null,
        arrivalAirport: arrAirport.rowCount ? arrAirport.rows[0].id : null,
        departureAirportName: depAirport.rowCount ? depAirport.rows[0].name : null,
        arrivalAirportName: arrAirport.rowCount ? arrAirport.rows[0].name : null,
      },
      economyPrice: f.economyPrice ? Number(f.economyPrice) : null,
      firstClassPrice: f.firstClassPrice ? Number(f.firstClassPrice) : null,
      businessPrice: f.businessPrice ? Number(f.businessPrice) : null,
      airline,
    });
  } catch (e: any) {
    return res.status(500).json({ error: 'Errore nel recupero del volo: ' + e.message });
  }
});

// GET /public/flights/:flightCode (details by code)
flightRouter.get('/public/flights/:flightCode', async (req: Request, res: Response) => {
  try {
    const { flightCode } = req.params as { flightCode: string };
    const r = await query('SELECT * FROM "Flight" WHERE "flightCode"=$1', [flightCode]);
    if (!r.rowCount) return res.status(404).json({ error: 'Volo non trovato' });
    const f = r.rows[0];
    const route = await query('SELECT r.*, cd.name as dep_name, ca.name as arr_name FROM "Route" r JOIN "City" cd ON cd.id=r."departureCity" JOIN "City" ca ON ca.id=r."arrivalCity" WHERE r.id=$1', [f.idRoute]);
    const depAirport = await query('SELECT id, name FROM "Airport" WHERE "idCity"=$1 ORDER BY id ASC LIMIT 1', [route.rows[0]?.departureCity]);
    const arrAirport = await query('SELECT id, name FROM "Airport" WHERE "idCity"=$1 ORDERBy id ASC LIMIT 1', [route.rows[0]?.arrivalCity]);
    const plane = await query('SELECT "idAirline" FROM "Airplane" WHERE registration=$1', [f.idAirplane]);
    let airline: any = null;
    if (plane.rowCount) {
      const ar = await query('SELECT name, "iataCode" FROM "Airline" WHERE id=$1', [plane.rows[0].idAirline]);
      airline = ar.rowCount ? { name: ar.rows[0].name, iataCode: ar.rows[0].iataCode } : null;
    }
    return res.json({
      id: f.id,
      flightCode: f.flightCode,
      departureRealTime: new Date(f.departureRealTime).toISOString(),
      arrivalRealTime: new Date(f.arrivalRealTime).toISOString(),
      departureTime: f.departureTime ? new Date(f.departureTime).toISOString() : null,
      arrivalTime: f.arrivalTime ? new Date(f.arrivalTime).toISOString() : null,
      departureCity: route.rows[0]?.dep_name || null,
      arrivalCity: route.rows[0]?.arr_name || null,
      departureAirportId: depAirport.rowCount ? depAirport.rows[0].id : null,
      arrivalAirportId: arrAirport.rowCount ? arrAirport.rows[0].id : null,
      departureAirportName: depAirport.rowCount ? depAirport.rows[0].name : null,
      arrivalAirportName: arrAirport.rowCount ? arrAirport.rows[0].name : null,
      route: {
        departureCityId: route.rows[0]?.departureCity || null,
        arrivalCityId: route.rows[0]?.arrivalCity || null,
        departureCityName: route.rows[0]?.dep_name || null,
        arrivalCityName: route.rows[0]?.arr_name || null,
        departureAirport: depAirport.rowCount ? depAirport.rows[0].id : null,
        arrivalAirport: arrAirport.rowCount ? arrAirport.rows[0].id : null,
        departureAirportName: depAirport.rowCount ? depAirport.rows[0].name : null,
        arrivalAirportName: arrAirport.rowCount ? arrAirport.rows[0].name : null,
      },
      economyPrice: f.economyPrice ? Number(f.economyPrice) : null,
      firstClassPrice: f.firstClassPrice ? Number(f.firstClassPrice) : null,
      businessPrice: f.businessPrice ? Number(f.businessPrice) : null,
      airline,
    });
  } catch (e: any) {
    return res.status(500).json({ error: 'Errore nel recupero del volo: ' + e.message });
  }
});

// GET /public/flights/:flightCode/airplane
flightRouter.get('/public/flights/:flightCode/airplane', async (req: Request, res: Response) => {
  try {
    const { flightCode } = req.params as { flightCode: string };
    const f = await query('SELECT id, "idAirplane" FROM "Flight" WHERE "flightCode"=$1', [flightCode]);
    if (!f.rowCount) return res.status(404).json({ error: 'Volo non trovato' });
    const airplane = await query('SELECT registration FROM "Airplane" WHERE registration=$1', [f.rows[0].idAirplane]);
    if (!airplane.rowCount) return res.status(404).json({ error: 'Aereo non trovato' });
    const config = await query('SELECT "totalRows","seatsPerRow","firstClassRows","businessClassRows","economyClassRows" FROM "AirplaneConfiguration" WHERE "idAirplane"=$1', [airplane.rows[0].registration]);
    return res.json({
      registration: airplane.rows[0].registration,
      configuration: config.rowCount ? {
        totalRows: config.rows[0].totalRows,
        seatsPerRow: config.rows[0].seatsPerRow,
        firstClassRows: config.rows[0].firstClassRows,
        businessClassRows: config.rows[0].businessClassRows,
        economyClassRows: config.rows[0].economyClassRows,
      } : null,
      flightId: f.rows[0].id,
    });
  } catch (e: any) {
    return res.status(500).json({ error: 'Errore nel recupero dei dettagli aereo: ' + e.message });
  }
});
