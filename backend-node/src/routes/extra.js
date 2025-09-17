import express from 'express';
import { query } from '../db.js';
import { authRequired } from '../middleware/auth.js';
import { ensureAirlineAccepted } from '../utils/airline.js';

export const extraRouter = express.Router();

// GET /airline/manual-seat-selection-price
extraRouter.get('/airline/manual-seat-selection-price', authRequired, async (req, res) => {
  try {
    const { ok, airline, res: err } = await ensureAirlineAccepted(req, res);
    if (!ok) return err;
    const name = 'Selezione posto manuale';
    const e = await query('SELECT id FROM "Extra" WHERE name=$1 LIMIT 1', [name]);
    if (!e.rowCount) return res.json({ configured: false, price: 0 });
    const ae = await query('SELECT price FROM "AirlineExtra" WHERE "idAirline"=$1 AND "idExtra"=$2', [airline.id, e.rows[0].id]);
    if (!ae.rowCount || ae.rows[0].price == null) return res.json({ configured: false, price: 0 });
    return res.json({ configured: true, price: Number(ae.rows[0].price) });
  } catch (er) {
    return res.status(500).json({ error: 'Errore nel recupero del prezzo selezione posto manuale: ' + er.message });
  }
});

// PUT /airline/manual-seat-selection-price
extraRouter.put('/airline/manual-seat-selection-price', authRequired, async (req, res) => {
  try {
    const { ok, airline, res: err } = await ensureAirlineAccepted(req, res);
    if (!ok) return err;
    const { price } = req.body || {};
    if (price == null || isNaN(Number(price)) || Number(price) < 0) {
      return res.status(400).json({ error: 'Il campo price è obbligatorio e deve essere >= 0' });
    }
    const name = 'Selezione posto manuale';
    let extraId;
    const e = await query('SELECT id FROM "Extra" WHERE name=$1 LIMIT 1', [name]);
    if (e.rowCount) {
      extraId = e.rows[0].id;
    } else {
      const ins = await query('INSERT INTO "Extra" (name, description, type) VALUES ($1,$2,$3) RETURNING id', [name, 'Costo per selezione manuale del posto', 'airline']);
      extraId = ins.rows[0].id;
    }
    const existing = await query('SELECT id FROM "AirlineExtra" WHERE "idAirline"=$1 AND "idExtra"=$2', [airline.id, extraId]);
    if (existing.rowCount) await query('UPDATE "AirlineExtra" SET price=$1 WHERE id=$2', [price, existing.rows[0].id]);
    else await query('INSERT INTO "AirlineExtra" ("idAirline","idExtra", price) VALUES ($1,$2,$3)', [airline.id, extraId, price]);
    return res.json({ message: 'Prezzo selezione posto manuale aggiornato', price: Number(price) });
  } catch (er) {
    return res.status(500).json({ error: 'Errore nell\'aggiornamento del prezzo selezione posto manuale: ' + er.message });
  }
});

// GET /airline/extras
extraRouter.get('/airline/extras', authRequired, async (req, res) => {
  try {
    const { ok, airline, res: err } = await ensureAirlineAccepted(req, res);
    if (!ok) return err;
    const r = await query('SELECT e.*, ae.price FROM "Extra" e LEFT JOIN "AirlineExtra" ae ON ae."idExtra"=e.id AND ae."idAirline"=$1', [airline.id]);
    const associatedExtras = [];
    const availableExtras = [];
    for (const row of r.rows) {
      const e = { id: row.id, name: row.name, description: row.description, type: row.type };
      if (row.price != null) associatedExtras.push({ ...e, price: Number(row.price) });
      else availableExtras.push(e);
    }
    return res.json({ associatedExtras, availableExtras });
  } catch (e) {
    return res.status(500).json({ error: 'Errore nel recupero degli extra: ' + e.message });
  }
});

// POST /airline/extras
extraRouter.post('/airline/extras', authRequired, async (req, res) => {
  try {
    const { ok, airline, res: err } = await ensureAirlineAccepted(req, res);
    if (!ok) return err;
    const { name, price, description = '', type = 'airline' } = req.body || {};
    if (!name || price == null) return res.status(400).json({ error: 'I campi name e price sono obbligatori' });
    const ins = await query('INSERT INTO "Extra" (name, description, type) VALUES ($1,$2,$3) RETURNING id, name, description, type', [name, description, type]);
    const e = ins.rows[0];
    await query('INSERT INTO "AirlineExtra" ("idAirline","idExtra", price) VALUES ($1,$2,$3)', [airline.id, e.id, price]);
    return res.status(201).json({ message: 'Extra aggiunto con successo', extra: { ...e, price: Number(price) } });
  } catch (e) {
    return res.status(500).json({ error: "Errore nell'aggiunta dell'extra: " + e.message });
  }
});

// PUT /airline/extras/:extraId
extraRouter.put('/airline/extras/:extraId', authRequired, async (req, res) => {
  try {
    const { ok, airline, res: err } = await ensureAirlineAccepted(req, res);
    if (!ok) return err;
    const { extraId } = req.params;
    const { name, description, type, price } = req.body || {};
    if (name) await query('UPDATE "Extra" SET name=$1 WHERE id=$2', [name, extraId]);
    if (description != null) await query('UPDATE "Extra" SET description=$1 WHERE id=$2', [description, extraId]);
    if (type) await query('UPDATE "Extra" SET type=$1 WHERE id=$2', [type, extraId]);
    if (price != null) {
      const existing = await query('SELECT id FROM "AirlineExtra" WHERE "idAirline"=$1 AND "idExtra"=$2', [airline.id, extraId]);
      if (existing.rowCount) await query('UPDATE "AirlineExtra" SET price=$1 WHERE id=$2', [price, existing.rows[0].id]);
      else await query('INSERT INTO "AirlineExtra" ("idAirline","idExtra", price) VALUES ($1,$2,$3)', [airline.id, extraId, price]);
    }
    const ret = await query('SELECT e.*, ae.price FROM "Extra" e LEFT JOIN "AirlineExtra" ae ON ae."idExtra"=e.id AND ae."idAirline"=$1 WHERE e.id=$2', [airline.id, extraId]);
    const row = ret.rows[0];
    return res.json({ message: 'Extra aggiornato con successo', extra: { id: row.id, name: row.name, description: row.description, type: row.type, price: row.price != null ? Number(row.price) : null } });
  } catch (e) {
    return res.status(500).json({ error: "Errore nell'aggiornamento dell'extra: " + e.message });
  }
});

// DELETE /airline/extras/:extraId
extraRouter.delete('/airline/extras/:extraId', authRequired, async (req, res) => {
  try {
    const { ok, airline, res: err } = await ensureAirlineAccepted(req, res);
    if (!ok) return err;
    const { extraId } = req.params;
    const usedByFlight = await query('SELECT 1 FROM "FlightExtra" WHERE "idExtra"=$1 LIMIT 1', [extraId]);
    const usedByTicket = await query('SELECT 1 FROM "TicketExtra" WHERE "idExtra"=$1 LIMIT 1', [extraId]);
    if (usedByFlight.rowCount || usedByTicket.rowCount) return res.status(400).json({ error: "Non è possibile eliminare l'extra perché è utilizzato da voli o biglietti" });
    await query('DELETE FROM "AirlineExtra" WHERE "idAirline"=$1 AND "idExtra"=$2', [airline.id, extraId]);
    const stillUsed = await query('SELECT 1 FROM "AirlineExtra" WHERE "idExtra"=$1 LIMIT 1', [extraId]);
    if (!stillUsed.rowCount) await query('DELETE FROM "Extra" WHERE id=$1', [extraId]);
    return res.json({ message: 'Extra eliminato con successo' });
  } catch (e) {
    return res.status(500).json({ error: "Errore nell'eliminazione dell'extra: " + e.message });
  }
});

// Flight extras list for airline management
extraRouter.get('/airline/flights/:flightCode/extras', authRequired, async (req, res) => {
  try {
    const { ok, airline, res: err } = await ensureAirlineAccepted(req, res);
    if (!ok) return err;
    const { flightCode } = req.params;
    const f = await query('SELECT id, "idRoute","idAirplane" FROM "Flight" WHERE "flightCode"=$1', [flightCode]);
    if (!f.rowCount) return res.status(404).json({ error: 'Volo non trovato' });
    // Flight extras already associated
    const assignedIds = await query('SELECT "idExtra" FROM "FlightExtra" WHERE "idFlight"=$1', [f.rows[0].id]);
    const assigned = assignedIds.rows.map(r => r.idExtra);
    const assignedExtras = await query('SELECT id, name, description FROM "Extra" WHERE id = ANY($1::int[])', [assigned.length ? assigned : [0]]);
    // Available extras (for simplicity show a subset by known IDs if not already assigned)
    const availableIds = [4, 5, 6, 2];
    const toShow = availableIds.filter(id => !assigned.includes(id));
    const available = toShow.length ? await query('SELECT id, name, description FROM "Extra" WHERE id = ANY($1::int[])', [toShow]) : { rows: [] };
    return res.json({
      flightExtras: assignedExtras.rows.map(e => ({ id: e.id, name: e.name, description: e.description, price: null })),
      availableExtras: available.rows.map(e => ({ id: e.id, name: e.name, description: e.description, price: null })),
    });
  } catch (e) {
    return res.status(500).json({ error: 'Errore nel recupero degli extra: ' + e.message });
  }
});

// POST add extra to flight
extraRouter.post('/airline/flights/:flightCode/extras', authRequired, async (req, res) => {
  try {
    const { ok, airline, res: err } = await ensureAirlineAccepted(req, res);
    if (!ok) return err;
    const { flightCode } = req.params;
    const { idExtra } = req.body || {};
    if (!idExtra) return res.status(400).json({ error: 'Il campo idExtra è obbligatorio' });
    const f = await query('SELECT id, "idAirplane" FROM "Flight" WHERE "flightCode"=$1', [flightCode]);
    if (!f.rowCount) return res.status(404).json({ error: 'Volo non trovato' });
    const plane = await query('SELECT "idAirline" FROM "Airplane" WHERE registration=$1', [f.rows[0].idAirplane]);
    if (!plane.rowCount || plane.rows[0].idAirline !== airline.id) return res.status(403).json({ error: 'Non sei autorizzato a aggiungere extra a questo volo' });
    const exists = await query('SELECT 1 FROM "FlightExtra" WHERE "idFlight"=$1 AND "idExtra"=$2', [f.rows[0].id, idExtra]);
    if (exists.rowCount) return res.status(400).json({ error: 'Extra già associato al volo' });
    await query('INSERT INTO "FlightExtra" ("idFlight","idExtra") VALUES ($1,$2)', [f.rows[0].id, idExtra]);
    const e = await query('SELECT id, name, description FROM "Extra" WHERE id=$1', [idExtra]);
    return res.status(201).json({ message: 'Extra aggiunto al volo con successo', extra: { ...e.rows[0], price: null } });
  } catch (e) {
    return res.status(500).json({ error: "Errore nell'aggiunta dell'extra: " + e.message });
  }
});

// DELETE flight extra
extraRouter.delete('/airline/flights/:flightCode/extras/:extraId', authRequired, async (req, res) => {
  try {
    const { ok, airline, res: err } = await ensureAirlineAccepted(req, res);
    if (!ok) return err;
    const { flightCode, extraId } = req.params;
    const f = await query('SELECT id, "idAirplane" FROM "Flight" WHERE "flightCode"=$1', [flightCode]);
    if (!f.rowCount) return res.status(404).json({ error: 'Volo non trovato' });
    const plane = await query('SELECT "idAirline" FROM "Airplane" WHERE registration=$1', [f.rows[0].idAirplane]);
    if (!plane.rowCount || plane.rows[0].idAirline !== airline.id) return res.status(403).json({ error: 'Non sei autorizzato a rimuovere extra da questo volo' });
    const bought = await query('SELECT 1 FROM "TicketExtra" te JOIN "Ticket" t ON t.id=te."idTicket" WHERE t."idFlight"=$1 AND te."idExtra"=$2 LIMIT 1', [f.rows[0].id, extraId]);
    if (bought.rowCount) return res.status(400).json({ error: "Non è possibile rimuovere l'extra perché è stato acquistato da alcuni passeggeri" });
    const del = await query('DELETE FROM "FlightExtra" WHERE "idFlight"=$1 AND "idExtra"=$2', [f.rows[0].id, extraId]);
    return res.json({ message: 'Extra rimosso dal volo con successo' });
  } catch (e) {
    return res.status(500).json({ error: "Errore nella rimozione dell'extra: " + e.message });
  }
});

// PUT /airline/extras/:extraId/price
extraRouter.put('/airline/extras/:extraId/price', authRequired, async (req, res) => {
  try {
    const { ok, airline, res: err } = await ensureAirlineAccepted(req, res);
    if (!ok) return err;
    const { extraId } = req.params;
    const { price } = req.body || {};
    if (price == null) return res.status(400).json({ error: 'Il campo price è obbligatorio' });
    const e = await query('SELECT id FROM "Extra" WHERE id=$1', [extraId]);
    if (!e.rowCount) return res.status(404).json({ error: 'Extra non trovato' });
    const existing = await query('SELECT id FROM "AirlineExtra" WHERE "idAirline"=$1 AND "idExtra"=$2', [airline.id, extraId]);
    if (existing.rowCount) await query('UPDATE "AirlineExtra" SET price=$1 WHERE id=$2', [price, existing.rows[0].id]);
    else await query('INSERT INTO "AirlineExtra" ("idAirline","idExtra", price) VALUES ($1,$2,$3)', [airline.id, extraId, price]);
    return res.json({ message: "Prezzo dell'extra aggiornato con successo", extra: { id: Number(extraId), price: Number(price) } });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
});

// GET /airports/:airportId/extras
extraRouter.get('/airports/:airportId/extras', async (req, res) => {
  try {
    const { airportId } = req.params;
    const airport = await query('SELECT id FROM "Airport" WHERE id=$1', [airportId]);
    if (!airport.rowCount) return res.status(404).json({ error: "L'aeroporto specificato non esiste" });
    const r = await query('SELECT e.id, e.name, e.description, e.type, ae.price FROM "Extra" e JOIN "AirportExtra" ae ON ae."idExtra"=e.id WHERE ae."idAirport"=$1', [airportId]);
    return res.json(r.rows.map(x => ({ ...x, price: x.price != null ? Number(x.price) : null })));
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
});

// POST /airports/:airportId/extras
extraRouter.post('/airports/:airportId/extras', async (req, res) => {
  try {
    const { airportId } = req.params;
    const { idExtra, price, name, description = '', type = 'airport' } = req.body || {};
    const airport = await query('SELECT id FROM "Airport" WHERE id=$1', [airportId]);
    if (!airport.rowCount) return res.status(404).json({ error: "L'aeroporto specificato non esiste" });
    let extraId = idExtra;
    if (idExtra) {
      const exists = await query('SELECT id FROM "Extra" WHERE id=$1', [idExtra]);
      if (!exists.rowCount) return res.status(404).json({ error: "L'extra specificato non esiste" });
      const dup = await query('SELECT 1 FROM "AirportExtra" WHERE "idAirport"=$1 AND "idExtra"=$2', [airportId, idExtra]);
      if (dup.rowCount) return res.status(400).json({ error: "Questo extra è già associato all'aeroporto" });
    } else if (name) {
      const ins = await query('INSERT INTO "Extra" (name, description, type) VALUES ($1,$2,$3) RETURNING id', [name, description, type]);
      extraId = ins.rows[0].id;
    } else {
      return res.status(400).json({ error: 'Deve essere fornito idExtra o name' });
    }
    const insAE = await query('INSERT INTO "AirportExtra" ("idAirport","idExtra", price) VALUES ($1,$2,$3) RETURNING id, "idAirport","idExtra", price', [airportId, extraId, price]);
    const row = insAE.rows[0];
    return res.status(201).json({ id: row.id, idAirport: row.idAirport, idExtra: row.idExtra, price: row.price != null ? Number(row.price) : null });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
});

// PUT /airports/:airportId/extras/:extraId
extraRouter.put('/airports/:airportId/extras/:extraId', async (req, res) => {
  try {
    const { airportId, extraId } = req.params;
    const { price } = req.body || {};
    const ae = await query('SELECT * FROM "AirportExtra" WHERE "idAirport"=$1 AND "idExtra"=$2', [airportId, extraId]);
    if (!ae.rowCount) return res.status(404).json({ error: "Questo extra non è associato all'aeroporto specificato" });
    await query('UPDATE "AirportExtra" SET price=$1 WHERE id=$2', [price, ae.rows[0].id]);
    const r = await query('SELECT id, "idAirport","idExtra", price FROM "AirportExtra" WHERE id=$1', [ae.rows[0].id]);
    const row = r.rows[0];
    return res.json({ id: row.id, idAirport: row.idAirport, idExtra: row.idExtra, price: row.price != null ? Number(row.price) : null });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
});

// DELETE /airports/:airportId/extras/:extraId
extraRouter.delete('/airports/:airportId/extras/:extraId', async (req, res) => {
  try {
    const { airportId, extraId } = req.params;
    const ae = await query('SELECT id FROM "AirportExtra" WHERE "idAirport"=$1 AND "idExtra"=$2', [airportId, extraId]);
    if (!ae.rowCount) return res.status(404).json({ error: "Questo extra non è associato all'aeroporto specificato" });
    await query('DELETE FROM "AirportExtra" WHERE id=$1', [ae.rows[0].id]);
    return res.json({ message: "Extra rimosso con successo dall'aeroporto" });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
});

// GET /airport/extras -> elenco globale con prezzo rappresentativo (min) tra tutti gli aeroporti
extraRouter.get('/airport/extras', async (_req, res) => {
  try {
    const r = await query(
      'SELECT e.id, e.name, e.description, e.type, MIN(ae.price) AS price ' +
      'FROM "Extra" e LEFT JOIN "AirportExtra" ae ON ae."idExtra"=e.id ' +
      'WHERE e.type=$1 ' +
      'GROUP BY e.id, e.name, e.description, e.type ' +
      'ORDER BY e.id ASC',
      ['airport']
    );
    const rows = r.rows.map(x => ({
      id: x.id,
      name: x.name,
      description: x.description,
      type: x.type,
      price: x.price != null ? Number(x.price) : null,
    }));
    return res.json(rows);
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
});

// Public: GET /public/flights/:flightCode/extras
extraRouter.get('/public/flights/:flightCode/extras', async (req, res) => {
  try {
    const { flightCode } = req.params;
    const f = await query('SELECT id, "idRoute","idAirplane" FROM "Flight" WHERE "flightCode"=$1', [flightCode]);
    if (!f.rowCount) return res.status(404).json({ error: 'Volo non trovato' });
    const flightId = f.rows[0].id;
    // Collect extras from flight, airline, and airports
    const added = new Set();
    const results = [];
    const pushExtra = (e, source, price) => {
      if (!added.has(e.id)) { results.push({ id: e.id, name: e.name, description: e.description, type: e.type, price: price ?? 0, source }); added.add(e.id); }
    };
    // Flight extras
    const fe = await query('SELECT e.id, e.name, e.description, e.type FROM "FlightExtra" fx JOIN "Extra" e ON e.id=fx."idExtra" WHERE fx."idFlight"=$1', [flightId]);
    for (const e of fe.rows) pushExtra(e, 'flight', await getExtraPrice(e.id, flightId));
    // Airline extras
    const airId = (await query('SELECT "idAirline" FROM "Airplane" WHERE registration=(SELECT "idAirplane" FROM "Flight" WHERE id=$1)', [flightId])).rows[0]?.idAirline;
    if (airId) {
      const ae = await query('SELECT e.id, e.name, e.description, e.type FROM "AirlineExtra" ax JOIN "Extra" e ON e.id=ax."idExtra" WHERE ax."idAirline"=$1', [airId]);
      for (const e of ae.rows) pushExtra(e, 'airline', await getExtraPrice(e.id, flightId));
    }
    // Airport extras
    const route = await query('SELECT "departureCity","arrivalCity" FROM "Route" WHERE id=$1', [f.rows[0].idRoute]);
    const depAirports = await query('SELECT id FROM "Airport" WHERE "idCity"=$1', [route.rows[0].departureCity]);
    const arrAirports = await query('SELECT id FROM "Airport" WHERE "idCity"=$1', [route.rows[0].arrivalCity]);
    const allAirports = [...depAirports.rows, ...arrAirports.rows];
    if (allAirports.length) {
      const ids = allAirports.map(a => a.id);
      const ax = await query('SELECT DISTINCT e.id, e.name, e.description, e.type FROM "AirportExtra" ax JOIN "Extra" e ON e.id=ax."idExtra" WHERE ax."idAirport" = ANY($1::int[])', [ids]);
      for (const e of ax.rows) pushExtra(e, 'airport', await getExtraPrice(e.id, flightId));
    }
    return res.json({ flightExtras: results });
  } catch (e) {
    return res.status(500).json({ error: 'Errore nel recupero degli extra: ' + e.message });
  }
});

// Helper to compute extra price priority
async function getExtraPrice(extraId, flightId) {
  // FlightExtra price
  const fe = await query('SELECT price FROM "FlightExtra" WHERE "idFlight"=$1 AND "idExtra"=$2', [flightId, extraId]);
  if (fe.rowCount && fe.rows[0].price != null) return Number(fe.rows[0].price);
  // AirlineExtra price
  const air = await query('SELECT "idAirline" FROM "Airplane" WHERE registration=(SELECT "idAirplane" FROM "Flight" WHERE id=$1)', [flightId]);
  if (air.rowCount) {
    const ae = await query('SELECT price FROM "AirlineExtra" WHERE "idAirline"=$1 AND "idExtra"=$2', [air.rows[0].idAirline, extraId]);
    if (ae.rowCount && ae.rows[0].price != null) return Number(ae.rows[0].price);
  }
  // AirportExtra price
  const route = await query('SELECT "departureCity","arrivalCity" FROM "Route" WHERE id=(SELECT "idRoute" FROM "Flight" WHERE id=$1)', [flightId]);
  const depAirports = await query('SELECT id FROM "Airport" WHERE "idCity"=$1', [route.rows[0].departureCity]);
  const arrAirports = await query('SELECT id FROM "Airport" WHERE "idCity"=$1', [route.rows[0].arrivalCity]);
  const ids = [...depAirports.rows, ...arrAirports.rows].map(a => a.id);
  if (ids.length) {
    const ax = await query('SELECT price FROM "AirportExtra" WHERE "idExtra"=$1 AND "idAirport" = ANY($2::int[]) LIMIT 1', [extraId, ids]);
    if (ax.rowCount && ax.rows[0].price != null) return Number(ax.rows[0].price);
  }
  return 0;
}

// POST /airline/extras/associate/:extraId -> associate existing extra to airline with a price
extraRouter.post('/airline/extras/associate/:extraId', authRequired, async (req, res) => {
  try {
    const { ok, airline, res: err } = await ensureAirlineAccepted(req, res);
    if (!ok) return err;
    const { extraId } = req.params;
    const { price } = req.body || {};
    if (price == null || isNaN(Number(price)) || Number(price) < 0) {
      return res.status(400).json({ error: 'Il campo price è obbligatorio e deve essere >= 0' });
    }
    const e = await query('SELECT id FROM "Extra" WHERE id=$1', [extraId]);
    if (!e.rowCount) return res.status(404).json({ error: 'Extra non trovato' });
    const existing = await query('SELECT id FROM "AirlineExtra" WHERE "idAirline"=$1 AND "idExtra"=$2', [airline.id, extraId]);
    if (existing.rowCount) return res.status(400).json({ error: 'Questo extra è già associato alla tua compagnia aerea' });
    await query('INSERT INTO "AirlineExtra" ("idAirline","idExtra", price) VALUES ($1,$2,$3)', [airline.id, extraId, Number(price)]);
    return res.status(201).json({ message: 'Extra associato con successo' });
  } catch (er) {
    return res.status(500).json({ error: "Errore nell'associazione dell'extra: " + er.message });
  }
});

// DELETE /airline/extras/dissociate/:extraId -> remove association between airline and extra
extraRouter.delete('/airline/extras/dissociate/:extraId', authRequired, async (req, res) => {
  try {
    const { ok, airline, res: err } = await ensureAirlineAccepted(req, res);
    if (!ok) return err;
    const { extraId } = req.params;
    // Prevent removal if the extra has been bought on any of the airline's flights
    // Collect flight ids for this airline
    const planes = await query('SELECT registration FROM "Airplane" WHERE "idAirline"=$1', [airline.id]);
    const regs = planes.rows.map(p => p.registration);
    if (regs.length) {
      const flights = await query('SELECT id FROM "Flight" WHERE "idAirplane" = ANY($1::text[])', [regs]);
      const fids = flights.rows.map(r => r.id);
      if (fids.length) {
        const bought = await query('SELECT 1 FROM "TicketExtra" te JOIN "Ticket" t ON t.id=te."idTicket" WHERE t."idFlight" = ANY($1::int[]) AND te."idExtra"=$2 LIMIT 1', [fids, extraId]);
        if (bought.rowCount) return res.status(400).json({ error: "Non è possibile dissociare l'extra perché è stato acquistato su alcuni voli" });
      }
    }
    await query('DELETE FROM "AirlineExtra" WHERE "idAirline"=$1 AND "idExtra"=$2', [airline.id, extraId]);
    return res.json({ message: 'Extra dissociato con successo' });
  } catch (er) {
    return res.status(500).json({ error: "Errore nella dissociazione dell'extra: " + er.message });
  }
});
