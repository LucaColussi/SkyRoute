import express, { Request, Response, Router } from 'express';
import { query, withTransaction } from '../db.ts';
import { authRequired } from '../middleware/auth.ts';
import { ensureAirlineAccepted } from '../utils/airline.ts';

export const airplaneRouter: Router = express.Router();

type AuthRequest = Request & { user?: { sub?: string } };

// GET /airline/airplanes
airplaneRouter.get('/airline/airplanes', authRequired as any, async (req: AuthRequest, res: Response) => {
  try {
    const { ok, airline, res: err }: any = await ensureAirlineAccepted(req, res);
    if (!ok) return err;
    const planes = await query(
      'SELECT a.registration, a.model, c."totalRows", c."seatsPerRow", c."firstClassRows", c."businessClassRows", c."economyClassRows" FROM "Airplane" a LEFT JOIN "AirplaneConfiguration" c ON c."idAirplane" = a.registration WHERE a."idAirline"=$1',
      [airline.id]
    );
    const result = planes.rows.map((r: any) => ({
      registration: r.registration,
      model: r.model,
      configuration: r.totalRows
        ? {
            totalRows: r.totalRows,
            seatsPerRow: r.seatsPerRow,
            totalSeats: r.seatsPerRow * r.totalRows,
            firstClassRows: r.firstClassRows,
            businessClassRows: r.businessClassRows,
            economyClassRows: r.economyClassRows,
          }
        : null,
    }));
    return res.json(result);
  } catch (e: any) {
    return res.status(500).json({ error: 'Errore nel recupero degli aeroplani: ' + e.message });
  }
});

// POST /airline/airplanes
airplaneRouter.post('/airline/airplanes', authRequired as any, async (req: AuthRequest, res: Response) => {
  try {
    const { ok, airline, res: err }: any = await ensureAirlineAccepted(req, res);
    if (!ok) return err;
    const { registration, model } = (req.body || {}) as Record<string, any>;
    for (const f of ['registration', 'model'])
      if (!(req.body as any)?.[f]) return res.status(400).json({ error: `Il campo ${f} è obbligatorio` });
    const exists = await query('SELECT 1 FROM "Airplane" WHERE registration=$1', [registration]);
    if (exists.rowCount) return res.status(400).json({ error: 'Registrazione aereo già esistente' });
    await query('INSERT INTO "Airplane" (registration, model, "idAirline") VALUES ($1,$2,$3)', [registration, model, airline.id]);
    return res.status(201).json({ message: 'Aereo aggiunto con successo', airplane: { registration, model } });
  } catch (e: any) {
    return res.status(500).json({ error: "Errore nell'aggiunta dell'aereo: " + e.message });
  }
});

// POST /airline/airplanes/with-config
airplaneRouter.post('/airline/airplanes/with-config', authRequired as any, async (req: AuthRequest, res: Response) => {
  try {
    const { ok, airline, res: err }: any = await ensureAirlineAccepted(req, res);
    if (!ok) return err;
    const { airplane, config } = (req.body || {}) as any;
    const seatsPerRow = parseInt(String(config?.seatsPerRow), 10);
    if (!airplane?.registration || !airplane?.model) return res.status(400).json({ error: 'Dati aereo mancanti' });
    if (!config || !Number.isInteger(seatsPerRow) || seatsPerRow < 1 || seatsPerRow > 8)
      return res.status(400).json({ error: 'Il numero di posti per riga deve essere compreso tra 1 e 8' });

    await withTransaction(async (client: any) => {
      await client.query('INSERT INTO "Airplane" (registration, model, "idAirline") VALUES ($1,$2,$3)', [airplane.registration, airplane.model, airline.id]);
      await client.query(
        'INSERT INTO "AirplaneConfiguration" ("idAirplane","totalRows","seatsPerRow","firstClassRows","businessClassRows","economyClassRows") VALUES ($1,$2,$3,$4,$5,$6)',
        [airplane.registration, config.totalRows, seatsPerRow, config.firstClassRows, config.businessClassRows, config.economyClassRows]
      );
      const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
      let currentRow = 1;
      const addSeats = async (rows: number, seatClass: 'first' | 'business' | 'economy') => {
        for (let r = currentRow; r < currentRow + rows; r++) {
          for (let c = 0; c < seatsPerRow; c++) {
            await client.query(
              'INSERT INTO "Seat" ("rowNumber","seatLetter","seatClass","idAirplane") VALUES ($1,$2,$3,$4)',
              [r, letters[c], seatClass, airplane.registration]
            );
          }
        }
        currentRow += rows;
      };
      await addSeats(config.firstClassRows, 'first');
      await addSeats(config.businessClassRows, 'business');
      await addSeats(config.economyClassRows, 'economy');
    });
    return res
      .status(201)
      .json({ message: 'Airplane with configuration added successfully', registration: airplane.registration });
  } catch (e: any) {
    return res.status(500).json({ error: e.message });
  }
});

// PUT /airline/airplanes/:registration
airplaneRouter.put('/airline/airplanes/:registration', authRequired as any, async (req: AuthRequest, res: Response) => {
  try {
    const { ok, airline, res: err }: any = await ensureAirlineAccepted(req, res);
    if (!ok) return err;
    const { registration } = req.params as { registration: string };
    const plane = await query('SELECT registration, model, "idAirline" FROM "Airplane" WHERE registration=$1', [registration]);
    if (!plane.rowCount) return res.status(404).json({ error: 'Aereo non trovato' });
    if (plane.rows[0].idAirline !== airline.id)
      return res.status(403).json({ error: 'Non sei autorizzato a modificare questo aereo' });
    const { model } = (req.body || {}) as { model?: string };
    if (model) await query('UPDATE "Airplane" SET model=$1 WHERE registration=$2', [model, registration]);
    return res.json({ message: 'Aereo aggiornato con successo', airplane: { registration, model: model || plane.rows[0].model } });
  } catch (e: any) {
    return res.status(500).json({ error: "Errore nell'aggiornamento dell'aereo: " + e.message });
  }
});

// DELETE /airline/airplanes/:registration
airplaneRouter.delete('/airline/airplanes/:registration', authRequired as any, async (req: AuthRequest, res: Response) => {
  try {
    const { ok, airline, res: err }: any = await ensureAirlineAccepted(req, res);
    if (!ok) return err;
    const { registration } = req.params as { registration: string };
    const plane = await query('SELECT registration, "idAirline" FROM "Airplane" WHERE registration=$1', [registration]);
    if (!plane.rowCount) return res.status(404).json({ error: 'Aereo non trovato' });
    if (plane.rows[0].idAirline !== airline.id)
      return res.status(403).json({ error: 'Non sei autorizzato a eliminare questo aereo' });
    const flights = await query('SELECT 1 FROM "Flight" WHERE "idAirplane"=$1 LIMIT 1', [registration]);
    if (flights.rowCount)
      return res.status(400).json({ error: "Non è possibile eliminare l'aereo perché ci sono voli associati ad esso" });
    await query('DELETE FROM "Seat" WHERE "idAirplane"=$1', [registration]);
    await query('DELETE FROM "AirplaneConfiguration" WHERE "idAirplane"=$1', [registration]);
    await query('DELETE FROM "Airplane" WHERE registration=$1', [registration]);
    return res.json({ message: 'Aereo eliminato con successo' });
  } catch (e: any) {
    return res.status(500).json({ error: "Errore nell'eliminazione dell'aereo: " + e.message });
  }
});

// Public seats for an airplane (with optional flightId for booked status and pricing)
airplaneRouter.get('/public/airplane/:registration/seats', async (req: Request, res: Response) => {
  try {
    const { registration } = req.params as { registration: string };
    const { flightId } = req.query as { flightId?: string };
    const airplane = await query('SELECT registration, model FROM "Airplane" WHERE registration=$1', [registration]);
    if (!airplane.rowCount) return res.status(404).json({ error: 'Aereo non trovato' });
    const seats = await query('SELECT id, "rowNumber","seatLetter","seatClass" FROM "Seat" WHERE "idAirplane"=$1', [registration]);
    const config = await query(
      'SELECT "totalRows","seatsPerRow","firstClassRows","businessClassRows","economyClassRows" FROM "AirplaneConfiguration" WHERE "idAirplane"=$1',
      [registration]
    );
    let bookedSeatIds: number[] = [];
    if (flightId) {
      const booked = await query(
        'SELECT bs."idSeat" FROM "BookedSeat" bs JOIN "Ticket" t ON t.id = bs."idTicket" WHERE t."idFlight"=$1',
        [flightId]
      );
      bookedSeatIds = booked.rows.map((r: any) => r.idSeat);
    }
    let priceByClass: Record<'first' | 'business' | 'economy', number> = { first: 0, business: 0, economy: 0 };
    if (flightId) {
      const prices = await query('SELECT "economyPrice","businessPrice","firstClassPrice" FROM "Flight" WHERE id=$1', [flightId]);
      if (prices.rowCount) {
        const p = prices.rows[0];
        priceByClass = {
          first: Number(p.firstClassPrice) || 0,
          business: Number(p.businessPrice) || 0,
          economy: Number(p.economyPrice) || 0,
        };
      }
    }
    const seatsData = seats.rows.map((s: any) => ({
      id: s.id,
      rowNumber: s.rowNumber,
      seatLetter: s.seatLetter,
      seatClass: s.seatClass as 'first' | 'business' | 'economy',
      price: flightId ? (priceByClass as any)[s.seatClass] || 0 : 0,
      isBooked: bookedSeatIds.includes(s.id),
    }));
    const organizedByRow: Record<number, any[]> = {} as any;
    for (const seat of seatsData) {
      (organizedByRow[seat.rowNumber] = organizedByRow[seat.rowNumber] || []).push(seat);
    }
    Object.values(organizedByRow).forEach((row: any[]) => row.sort((a, b) => a.seatLetter.localeCompare(b.seatLetter)));
    const cfg = config.rowCount ? (config.rows[0] as any) : null;
    return res.json({
      seats: seatsData,
      organizedByRow,
      configuration: cfg
        ? {
            totalRows: cfg.totalRows,
            seatsPerRow: cfg.seatsPerRow,
            firstClassRows: cfg.firstClassRows,
            businessClassRows: cfg.businessClassRows,
            economyClassRows: cfg.economyClassRows,
          }
        : null,
    });
  } catch (e: any) {
    return res.status(500).json({ error: 'Errore nel recupero dei posti: ' + e.message });
  }
});
