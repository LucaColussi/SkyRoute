import express from 'express';
import bcrypt from 'bcryptjs';
import { query } from '../db.js';
import { authRequired } from '../middleware/auth.js';

export const airlineRouter = express.Router();

// Public: accepted airlines
airlineRouter.get('/public/airlines', async (_req, res) => {
  try {
    const r = await query('SELECT id, name, "iataCode", country FROM "Airline" WHERE "requestStatus" = $1', ['accepted']);
    return res.json(r.rows);
  } catch (e) {
    return res.status(500).json({ error: 'Errore nel recupero delle compagnie aeree: ' + e.message });
  }
});

// Pending airlines
airlineRouter.get('/airlines/pending', async (_req, res) => {
  try {
    const r = await query('SELECT id, name, "iataCode","icaoCode", country, email, "requestStatus" FROM "Airline" WHERE "requestStatus"=$1', ['pending']);
    return res.json(r.rows);
  } catch (e) {
    return res.status(500).json({ error: 'Errore nel recupero delle richieste: ' + e.message });
  }
});

// Approve airline
airlineRouter.put('/airlines/:airlineId/approve', async (req, res) => {
  try {
    const { airlineId } = req.params;
    const r = await query('UPDATE "Airline" SET "requestStatus"=$1 WHERE id=$2 RETURNING id, name, "requestStatus"', ['accepted', airlineId]);
    if (!r.rowCount) return res.status(404).json({ error: 'Compagnia aerea non trovata' });
    return res.json({ message: 'Compagnia aerea approvata con successo', airline: r.rows[0] });
  } catch (e) {
    return res.status(500).json({ error: "Errore nell'approvazione della compagnia aerea: " + e.message });
  }
});

// Deny airline
airlineRouter.put('/airlines/:airlineId/deny', async (req, res) => {
  try {
    const { airlineId } = req.params;
    const r = await query('UPDATE "Airline" SET "requestStatus"=$1 WHERE id=$2 RETURNING id, name, "requestStatus"', ['denied', airlineId]);
    if (!r.rowCount) return res.status(404).json({ error: 'Compagnia aerea non trovata' });
    return res.json({ message: 'Compagnia aerea rifiutata con successo', airline: r.rows[0] });
  } catch (e) {
    return res.status(500).json({ error: "Errore nel rifiuto della compagnia aerea: " + e.message });
  }
});

// Admin add airline
airlineRouter.post('/admin/airlines', async (req, res) => {
  try {
    const { name, iataCode, icaoCode, country, email, password } = req.body || {};
    for (const f of ['name','iataCode','icaoCode','country','email','password']) {
      if (!req.body?.[f]) return res.status(400).json({ error: `Il campo ${f} è obbligatorio` });
    }
    const emailExists = await query('SELECT 1 FROM "Airline" WHERE email=$1', [email]);
    if (emailExists.rowCount) return res.status(400).json({ error: 'Email già registrata' });
    const iataExists = await query('SELECT 1 FROM "Airline" WHERE "iataCode"=$1', [iataCode]);
    if (iataExists.rowCount) return res.status(400).json({ error: 'Codice IATA già registrato' });
    const icaoExists = await query('SELECT 1 FROM "Airline" WHERE "icaoCode"=$1', [icaoCode]);
    if (icaoExists.rowCount) return res.status(400).json({ error: 'Codice ICAO già registrato' });
    const hash = await bcrypt.hash(password, 10);
    const ins = await query('INSERT INTO "Airline" (name, "iataCode","icaoCode", country, email, "passwordHash","requestStatus") VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id, name, "iataCode","icaoCode", country, email, "requestStatus"', [name, iataCode, icaoCode, country, email, hash, 'pending']);
    return res.status(201).json({ message: "Compagnia aerea aggiunta con successo dall'admin", airline: ins.rows[0] });
  } catch (e) {
    return res.status(500).json({ error: 'Errore durante la registrazione: ' + e.message });
  }
});

// First login: change temporary password (airline)
// PUT /airline/first-login/change-password
airlineRouter.put('/airline/first-login/change-password', authRequired, async (req, res) => {
  try {
    const email = req.user?.sub;
    if (!email) return res.status(401).json({ error: 'Accesso non autorizzato' });
    const a = await query('SELECT id, "requestStatus" FROM "Airline" WHERE email=$1', [email]);
    if (!a.rowCount) return res.status(403).json({ error: 'Accesso non autorizzato' });
    if (a.rows[0].requestStatus !== 'pending') {
      return res.status(403).json({ error: 'Operazione non consentita: primo accesso già completato' });
    }
    const { newPassword } = req.body || {};
    if (!newPassword || typeof newPassword !== 'string' || newPassword.length < 8) {
      return res.status(400).json({ error: 'La nuova password deve contenere almeno 8 caratteri' });
    }
    const hash = await bcrypt.hash(newPassword, 10);
    await query('UPDATE "Airline" SET "passwordHash"=$1, "requestStatus"=$2 WHERE id=$3', [hash, 'accepted', a.rows[0].id]);
    return res.json({ message: 'Password aggiornata con successo. Primo accesso completato.' });
  } catch (e) {
    return res.status(500).json({ error: 'Errore durante il cambio password: ' + e.message });
  }
});

// Airline flight statistics
airlineRouter.get('/airline/statistics/flights', async (req, res) => {
  try {
    // This endpoint expects Authorization header (Bearer) in the original app; here we accept email via JWT in upstream middleware if present, otherwise return 401
    const auth = req.headers.authorization || '';
    if (!auth.startsWith('Bearer ')) return res.status(401).json({ error: 'Accesso non autorizzato' });
    // Find airline by JWT identity
    const token = auth.slice(7);
    const jwt = (await import('jsonwebtoken')).default;
    const payload = jwt.verify(token, process.env.JWT_SECRET_KEY || 'super-secret-key-temporaneo');
    const email = payload.sub;
    const air = await query('SELECT id, "requestStatus" FROM "Airline" WHERE email=$1', [email]);
    if (!air.rowCount) return res.status(403).json({ error: 'Accesso non autorizzato' });
    if (air.rows[0].requestStatus !== 'accepted') return res.status(403).json({ error: 'La tua richiesta di registrazione non è stata ancora approvata' });

    const airlineId = air.rows[0].id;
    const planes = await query('SELECT registration FROM "Airplane" WHERE "idAirline"=$1', [airlineId]);
    const regs = planes.rows.map(r => r.registration);
    const flights = regs.length ? await query('SELECT * FROM "Flight" WHERE "idAirplane" = ANY($1::text[])', [regs]) : { rows: [] };
    const totalFlights = flights.rows.length;
    const now = new Date();
    let completedFlights = 0;
    for (const f of flights.rows) {
      const arr = new Date(f.arrivalRealTime);
      if (arr < now) completedFlights++;
    }
    const upcomingFlights = totalFlights - completedFlights;
    // Tickets by flight
    const ticketsByFlight = {};
    for (const f of flights.rows) {
      const count = await query('SELECT COUNT(*)::int AS c FROM "Ticket" WHERE "idFlight"=$1', [f.id]);
      ticketsByFlight[f.flightCode] = count.rows[0].c;
    }
    // Popular routes
    const popularity = {};
    for (const f of flights.rows) {
      const r = await query('SELECT r.id, c1.name as dep, c2.name as arr FROM "Route" r JOIN "City" c1 ON c1.id=r."departureCity" JOIN "City" c2 ON c2.id=r."arrivalCity" WHERE r.id=$1', [f.idRoute]);
      const key = `${r.rows[0].dep} - ${r.rows[0].arr}`;
      const c = ticketsByFlight[f.flightCode] || 0;
      if (popularity[key]) { popularity[key].count += c; popularity[key].flights += 1; }
      else popularity[key] = { count: c, flights: 1, departure: r.rows[0].dep, arrival: r.rows[0].arr };
    }
    const popularRoutes = Object.entries(popularity).map(([route, v]) => ({ route, ...v })).sort((a,b)=>b.count-a.count);
    // Tickets by class
    const economy = await query('SELECT COUNT(*)::int AS c FROM "Ticket" t JOIN "Flight" f ON f.id=t."idFlight" WHERE f."idAirplane" = ANY($1::text[]) AND t."ticketClass"=$2', [regs, 'Economy']);
    const business = await query('SELECT COUNT(*)::int AS c FROM "Ticket" t JOIN "Flight" f ON f.id=t."idFlight" WHERE f."idAirplane" = ANY($1::text[]) AND t."ticketClass"=$2', [regs, 'Business']);
    const first = await query('SELECT COUNT(*)::int AS c FROM "Ticket" t JOIN "Flight" f ON f.id=t."idFlight" WHERE f."idAirplane" = ANY($1::text[]) AND t."ticketClass"=$2', [regs, 'First Class']);
    const totalTickets = economy.rows[0].c + business.rows[0].c + first.rows[0].c;
    // Monthly tickets
    const monthly = await query('SELECT to_char("purchaseDate", \'YYYY-MM\') as m, COUNT(*)::int AS c FROM "Ticket" t JOIN "Flight" f ON f.id=t."idFlight" WHERE f."idAirplane" = ANY($1::text[]) GROUP BY 1 ORDER BY 1', [regs]);
    const monthlyTickets = monthly.rows.map(r => ({ month: r.m, tickets: r.c }));
    return res.json({
      totalFlights,
      completedFlights,
      upcomingFlights,
      ticketsByFlight,
      popularRoutes,
      ticketsByClass: { economy: economy.rows[0].c, business: business.rows[0].c, firstClass: first.rows[0].c, total: totalTickets },
      monthlyTickets,
    });
  } catch (e) {
    return res.status(500).json({ error: 'Errore nel recupero delle statistiche: ' + e.message });
  }
});

// Airline revenue report
airlineRouter.get('/airline/statistics/revenue', async (req, res) => {
  try {
    const auth = req.headers.authorization || '';
    if (!auth.startsWith('Bearer ')) return res.status(401).json({ error: 'Accesso non autorizzato' });
    const jwt = (await import('jsonwebtoken')).default;
    const payload = jwt.verify(auth.slice(7), process.env.JWT_SECRET_KEY || 'super-secret-key-temporaneo');
    const email = payload.sub;
    const air = await query('SELECT id, "requestStatus" FROM "Airline" WHERE email=$1', [email]);
    if (!air.rowCount) return res.status(403).json({ error: 'Accesso non autorizzato' });
    if (air.rows[0].requestStatus !== 'accepted') return res.status(403).json({ error: 'La tua richiesta di registrazione non è stata ancora approvata' });
    const airlineId = air.rows[0].id;
    const planes = await query('SELECT registration FROM "Airplane" WHERE "idAirline"=$1', [airlineId]);
    const regs = planes.rows.map(p => p.registration);
    const flights = regs.length ? await query('SELECT * FROM "Flight" WHERE "idAirplane" = ANY($1::text[])', [regs]) : { rows: [] };
    let totalRevenue = 0;
    const revenueByFlight = {};
    const revenueByClass = { economy: 0, business: 0, firstClass: 0 };
    const revenueByExtraType = {};
    const revenueByMonth = {};
    for (const f of flights.rows) {
      let fr = 0;
      for (const [cls, priceField] of [['Economy','economyPrice'], ['Business','businessPrice'], ['First Class','firstClassPrice']]) {
        const cnt = await query('SELECT COUNT(*)::int AS c FROM "Ticket" WHERE "idFlight"=$1 AND "ticketClass"=$2', [f.id, cls]);
        const unit = f[priceField] ? Number(f[priceField]) : 0;
        const add = cnt.rows[0].c * unit;
        if (cls === 'Economy') revenueByClass.economy += add;
        if (cls === 'Business') revenueByClass.business += add;
        if (cls === 'First Class') revenueByClass.firstClass += add;
        fr += add;
        const months = await query('SELECT to_char("purchaseDate", \'YYYY-MM\') as m, COUNT(*)::int AS c FROM "Ticket" WHERE "idFlight"=$1 AND "ticketClass"=$2 GROUP BY 1', [f.id, cls]);
        for (const m of months.rows) {
          revenueByMonth[m.m] = (revenueByMonth[m.m] || 0) + m.c * unit;
        }
      }
      revenueByFlight[f.flightCode] = fr;
      totalRevenue += fr;
    }
    // Extras revenue
    const ticketIds = await query('SELECT id, "purchaseDate" FROM "Ticket" t WHERE t."idFlight" = ANY($1::int[])', [flights.rows.map(f=>f.id)]);
    if (ticketIds.rowCount) {
      const ids = ticketIds.rows.map(t=>t.id);
      if (ids.length) {
        const ex = await query('SELECT te."idTicket", te.price, e.name FROM "TicketExtra" te JOIN "Extra" e ON e.id=te."idExtra" WHERE te."idTicket" = ANY($1::int[])', [ids]);
        for (const row of ex.rows) {
          const price = row.price ? Number(row.price) : 0;
          revenueByExtraType[row.name] = (revenueByExtraType[row.name] || 0) + price;
          const month = (ticketIds.rows.find(t=>t.id===row.idTicket)?.purchaseDate) ? new Date(ticketIds.rows.find(t=>t.id===row.idTicket).purchaseDate) : null;
          if (month) {
            const key = month.toISOString().slice(0,7);
            revenueByMonth[key] = (revenueByMonth[key] || 0) + price;
          }
        }
      }
    }
    const monthlyRevenue = Object.entries(revenueByMonth).sort(([a],[b])=> a.localeCompare(b)).map(([month, revenue]) => ({ month, revenue }));
    const extraRevenue = Object.values(revenueByExtraType).reduce((a,b)=>a+b,0);
    return res.json({
      totalRevenue: totalRevenue + extraRevenue,
      ticketRevenue: totalRevenue,
      extraRevenue,
      revenueByFlight,
      revenueByClass,
      revenueByExtraType,
      monthlyRevenue,
    });
  } catch (e) {
    return res.status(500).json({ error: 'Errore nel recupero del report delle entrate: ' + e.message });
  }
});


// Register airline (pending)
airlineRouter.post('/register-airline', async (req, res) => {
  try {
    const { name, iataCode, icaoCode, country, email, password } = req.body || {};
    for (const f of ['name','iataCode','icaoCode','country','email','password']) {
      if (!req.body?.[f]) return res.status(400).json({ error: `Il campo ${f} è obbligatorio` });
    }
    const emailExists = await query('SELECT 1 FROM "Airline" WHERE email=$1', [email]);
    if (emailExists.rowCount) return res.status(400).json({ error: 'Email già registrata' });
    const iataExists = await query('SELECT 1 FROM "Airline" WHERE "iataCode"=$1', [iataCode]);
    if (iataExists.rowCount) return res.status(400).json({ error: 'Codice IATA già registrato' });
    const icaoExists = await query('SELECT 1 FROM "Airline" WHERE "icaoCode"=$1', [icaoCode]);
    if (icaoExists.rowCount) return res.status(400).json({ error: 'Codice ICAO già registrato' });

    const hash = await bcrypt.hash(password, 10);
    await query(
      'INSERT INTO "Airline" (name, "iataCode","icaoCode", country, email, "passwordHash","requestStatus") VALUES ($1,$2,$3,$4,$5,$6,$7)',
      [name, iataCode, icaoCode, country, email, hash, 'pending']
    );
    return res.status(201).json({ message: 'Richiesta di registrazione inviata con successo', status: 'pending' });
  } catch (e) {
    return res.status(500).json({ error: 'Errore durante la registrazione: ' + e.message });
  }
});
