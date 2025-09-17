import express from 'express';
import { query, withTransaction } from '../db.js';
import { authRequired } from '../middleware/auth.js';

export const ticketRouter = express.Router();

// Helper: compute extra price priority similar to Flask version
async function getExtraPrice(extraId, flightId) {
  const fe = await query('SELECT price FROM "FlightExtra" WHERE "idFlight"=$1 AND "idExtra"=$2', [flightId, extraId]);
  if (fe.rowCount && fe.rows[0].price != null) return Number(fe.rows[0].price);
  const air = await query('SELECT "idAirline" FROM "Airplane" WHERE registration=(SELECT "idAirplane" FROM "Flight" WHERE id=$1)', [flightId]);
  if (air.rowCount) {
    const ae = await query('SELECT price FROM "AirlineExtra" WHERE "idAirline"=$1 AND "idExtra"=$2', [air.rows[0].idAirline, extraId]);
    if (ae.rowCount && ae.rows[0].price != null) return Number(ae.rows[0].price);
  }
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

// POST /tickets/purchase
ticketRouter.post('/tickets/purchase', authRequired, async (req, res) => {
  try {
    const { flightId, passengers, paymentDetails } = req.body || {};
    if (flightId == null || !Array.isArray(passengers) || !paymentDetails) return res.status(400).json({ error: 'Il campo flightId, passengers e paymentDetails sono obbligatori' });
    const flight = await query('SELECT * FROM "Flight" WHERE id=$1', [flightId]);
    if (!flight.rowCount) return res.status(404).json({ error: 'Volo non trovato' });
    // Simple payment validation
    if (!paymentDetails.cardNumber || String(paymentDetails.cardNumber).length !== 16) return res.status(400).json({ error: 'Numero di carta non valido' });
    if (!paymentDetails.cardHolderName) return res.status(400).json({ error: 'Nome del titolare della carta richiesto' });

    const email = req.user?.sub;
    const passengerOwner = await query('SELECT id, email FROM "Passenger" WHERE email=$1', [email]);
    if (!passengerOwner.rowCount) return res.status(404).json({ error: 'Utente non trovato. Effettua il login.' });

    const created = [];
    await withTransaction(async (client) => {
      for (const p of passengers) {
        // Normalize class
        const tclassRaw = (p.ticketClass || p.type || 'Economy').toString();
        const tclass = (/^economy$/i.test(tclassRaw) ? 'Economy' : /^business$/i.test(tclassRaw) ? 'Business' : (/^first( class)?$/i.test(tclassRaw) ? 'First Class' : 'Economy'));
        // Insert ticket
      // Determine seat selection metadata
      let isSeatManuallySelected = !!p.isSeatManuallySelected || (!!p.assignedSeatId && p.assignedSeatId !== -1);
      let manualSeatPrice = 0;
      if (isSeatManuallySelected) {
        // Prefer client-provided unit price if valid, else compute via extras
        const clientSeatPrice = Number(p.seatSelectionPrice);
        if (!isNaN(clientSeatPrice) && clientSeatPrice > 0) {
          manualSeatPrice = clientSeatPrice;
        } else {
          const extraIdRow = await client.query('SELECT id FROM "Extra" WHERE name=$1 LIMIT 1', ['Selezione posto manuale']);
          if (extraIdRow.rowCount) {
            manualSeatPrice = await getExtraPrice(extraIdRow.rows[0].id, flightId);
          }
        }
      }

      const ins = await client.query('INSERT INTO "Ticket" ("purchaseDate","ticketClass","idPassenger","idFlight","passengerFirstName","passengerLastName","seatSelectionPrice","isSeatManuallySelected") VALUES (NOW(),$1,$2,$3,$4,$5,$6,$7) RETURNING id, "ticketClass"', [tclass, passengerOwner.rows[0].id, flightId, p.firstName, p.lastName, manualSeatPrice, isSeatManuallySelected]);
        const ticketId = ins.rows[0].id;
        let seatId = null;
        // Seat assignment
        if (p.assignedSeatId && p.assignedSeatId !== -1) {
          seatId = Number(p.assignedSeatId);
          await client.query('INSERT INTO "BookedSeat" ("idSeat","idTicket") VALUES ($1,$2)', [seatId, ticketId]);
        } else {
          // Automatic assignment within class
          const seatClass = /^business$/i.test(tclassRaw) ? 'business' : (/^first( class)?$/i.test(tclassRaw) ? 'first' : 'economy');
        const available = await client.query(
          'SELECT s.id, s."rowNumber", s."seatLetter" FROM "Seat" s WHERE s."seatClass"=$1 AND s."idAirplane"=(SELECT "idAirplane" FROM "Flight" WHERE id=$2) AND s.id NOT IN (SELECT bs."idSeat" FROM "BookedSeat" bs JOIN "Ticket" t ON t.id=bs."idTicket" WHERE t."idFlight"=$2)',
          [seatClass, flightId]
        );
        if (available.rowCount) {
          seatId = available.rows[Math.floor(Math.random()*available.rowCount)].id;
          await client.query('INSERT INTO "BookedSeat" ("idSeat","idTicket") VALUES ($1,$2)', [seatId, ticketId]);
        }
        }
        // Extras
        if (p.selectedExtras) {
          for (const [extraIdStr, isSel] of Object.entries(p.selectedExtras)) {
            if (isSel) {
              const extraId = Number(extraIdStr);
              const price = await getExtraPrice(extraId, flightId);
            await client.query('INSERT INTO "TicketExtra" ("idTicket","idExtra", price) VALUES ($1,$2,$3)', [ticketId, extraId, price]);
            }
          }
        }
        created.push({ id: ticketId, passenger: { firstName: p.firstName, lastName: p.lastName, email }, ticketClass: ins.rows[0].ticketClass, purchaseDate: new Date().toISOString(), flightId, seatId, selectedExtras: p.selectedExtras ? Object.keys(p.selectedExtras) : [] });
      }
    });
    return res.status(201).json({ message: 'Biglietti acquistati con successo', tickets: created, totalAmount: paymentDetails.totalAmount || 0, paymentStatus: 'completed', transactionId: `TXN_${Date.now()}_${flightId}` });
  } catch (e) {
    return res.status(500).json({ error: "Errore durante l'acquisto dei biglietti: " + e.message });
  }
});

// POST /tickets/purchase-stopover
ticketRouter.post('/tickets/purchase-stopover', authRequired, async (req, res) => {
  try {
    const body = req.body || {};
    let firstFlightId = body.firstFlightId;
    let secondFlightId = body.secondFlightId;
    let passengers = body.passengers;
    let paymentDetails = body.paymentDetails;

    // Support nested payload shape: { stopoverData: { firstFlightId, secondFlightId }, passengers: [{ firstFlight: {...}, secondFlight: {...} }], paymentDetails }
    let passengersFirst = undefined;
    let passengersSecond = undefined;
    if (body.stopoverData) {
      firstFlightId = body.stopoverData.firstFlightId;
      secondFlightId = body.stopoverData.secondFlightId;
      const raw = Array.isArray(body.passengers) ? body.passengers : [];
      const toMap = (arr) => {
        const map = {};
        if (Array.isArray(arr)) arr.forEach((id) => map[String(id)] = true);
        return map;
      };
      passengersFirst = raw.map((p) => ({
        firstName: p.firstName,
        lastName: p.lastName,
        ticketClass: p.firstFlight?.ticketClass || 'Economy',
        assignedSeatId: p.firstFlight?.assignedSeatId ?? -1,
        isSeatManuallySelected: !!p.firstFlight?.isSeatManuallySelected,
        seatSelectionPrice: p.firstFlight?.seatSelectionPrice ?? 0,
        selectedExtras: toMap(p.firstFlight?.selectedExtras)
      }));
      passengersSecond = raw.map((p) => ({
        firstName: p.firstName,
        lastName: p.lastName,
        ticketClass: p.secondFlight?.ticketClass || 'Economy',
        assignedSeatId: p.secondFlight?.assignedSeatId ?? -1,
        isSeatManuallySelected: !!p.secondFlight?.isSeatManuallySelected,
        seatSelectionPrice: p.secondFlight?.seatSelectionPrice ?? 0,
        selectedExtras: toMap(p.secondFlight?.selectedExtras)
      }));
      paymentDetails = body.paymentDetails || {};
    }

    if (!firstFlightId || !secondFlightId || !paymentDetails) {
      return res.status(400).json({ error: 'Campi richiesti: firstFlightId, secondFlightId, passengers, paymentDetails' });
    }
    // Reuse purchase logic for two flights
    const doPurchase = async (flightId) => {
      const created = [];
      for (const p of passengers) {
        const tclassRaw = (p.ticketClass || p.type || 'Economy').toString();
        const tclass = (/^economy$/i.test(tclassRaw) ? 'Economy' : /^business$/i.test(tclassRaw) ? 'Business' : (/^first( class)?$/i.test(tclassRaw) ? 'First Class' : 'Economy'));
        const owner = await query('SELECT id FROM "Passenger" WHERE email=$1', [req.user?.sub]);
        let isSeatManuallySelected = false;
        let manualSeatPrice = 0;
        if (p.assignedSeatId && p.assignedSeatId !== -1) {
          isSeatManuallySelected = true;
          const extraIdRow = await query('SELECT id FROM "Extra" WHERE name=$1 LIMIT 1', ['Selezione posto manuale']);
          if (extraIdRow.rowCount) {
            manualSeatPrice = await getExtraPrice(extraIdRow.rows[0].id, flightId);
          }
        }
        const ins = await query('INSERT INTO "Ticket" ("purchaseDate","ticketClass","idPassenger","idFlight","passengerFirstName","passengerLastName","seatSelectionPrice","isSeatManuallySelected") VALUES (NOW(),$1,$2,$3,$4,$5,$6,$7) RETURNING id, "ticketClass"', [tclass, owner.rows[0].id, flightId, p.firstName, p.lastName, manualSeatPrice, isSeatManuallySelected]);
        const ticketId = ins.rows[0].id;
        let seatId = null;
        if (p.assignedSeatId && p.assignedSeatId !== -1) {
          // Respect manual selection for stopover purchase (non-TX helper)
          seatId = Number(p.assignedSeatId);
          await query('INSERT INTO "BookedSeat" ("idSeat","idTicket") VALUES ($1,$2)', [seatId, ticketId]);
        } else {
          // Automatic assignment within class
          const seatClass = /^business$/i.test(tclassRaw) ? 'business' : (/^first( class)?$/i.test(tclassRaw) ? 'first' : 'economy');
          const available = await query(
            'SELECT s.id FROM "Seat" s WHERE s."seatClass"=$1 AND s."idAirplane"=(SELECT "idAirplane" FROM "Flight" WHERE id=$2) AND s.id NOT IN (SELECT bs."idSeat" FROM "BookedSeat" bs JOIN "Ticket" t ON t.id=bs."idTicket" WHERE t."idFlight"=$2)',
            [seatClass, flightId]
          );
          if (available.rowCount) {
            seatId = available.rows[Math.floor(Math.random()*available.rowCount)].id;
            await query('INSERT INTO "BookedSeat" ("idSeat","idTicket") VALUES ($1,$2)', [seatId, ticketId]);
          }
        }
        // extras
        if (p.selectedExtras) {
          for (const [extraIdStr, isSel] of Object.entries(p.selectedExtras)) {
            if (isSel) {
              const extraId = Number(extraIdStr);
              const price = await getExtraPrice(extraId, flightId);
              await query('INSERT INTO "TicketExtra" ("idTicket","idExtra", price) VALUES ($1,$2,$3)', [ticketId, extraId, price]);
            }
          }
        }
        created.push({ id: ticketId, flightId, seatId, ticketClass: ins.rows[0].ticketClass });
      }
      return created;
    };

    let first, second;
    await withTransaction(async (client) => {
      const doPurchaseTx = async (flightId, paxList) => {
        const created = [];
        for (const p of paxList) {
          const tclassRaw = (p.ticketClass || p.type || 'Economy').toString();
          const tclass = (/^economy$/i.test(tclassRaw) ? 'Economy' : /^business$/i.test(tclassRaw) ? 'Business' : (/^first( class)?$/i.test(tclassRaw) ? 'First Class' : 'Economy'));
          const owner = await client.query('SELECT id FROM "Passenger" WHERE email=$1', [req.user?.sub]);
          let isSeatManuallySelected = !!p.isSeatManuallySelected || (!!p.assignedSeatId && p.assignedSeatId !== -1);
          let manualSeatPrice = 0;
          if (isSeatManuallySelected) {
            const clientSeatPrice = Number(p.seatSelectionPrice);
            if (!isNaN(clientSeatPrice) && clientSeatPrice > 0) {
              manualSeatPrice = clientSeatPrice;
            } else {
              const extraIdRow = await client.query('SELECT id FROM "Extra" WHERE name=$1 LIMIT 1', ['Selezione posto manuale']);
              if (extraIdRow.rowCount) {
                manualSeatPrice = await getExtraPrice(extraIdRow.rows[0].id, flightId);
              }
            }
          }
          const ins = await client.query('INSERT INTO "Ticket" ("purchaseDate","ticketClass","idPassenger","idFlight","passengerFirstName","passengerLastName","seatSelectionPrice","isSeatManuallySelected") VALUES (NOW(),$1,$2,$3,$4,$5,$6,$7) RETURNING id, "ticketClass"', [tclass, owner.rows[0].id, flightId, p.firstName, p.lastName, manualSeatPrice, isSeatManuallySelected]);
          const ticketId = ins.rows[0].id;
          let seatId = null;
          if (p.assignedSeatId && p.assignedSeatId !== -1) {
            // Respect manual selection for stopover purchase (TX helper)
            seatId = Number(p.assignedSeatId);
            await client.query('INSERT INTO "BookedSeat" ("idSeat","idTicket") VALUES ($1,$2)', [seatId, ticketId]);
          } else {
            // Automatic assignment within class
            const seatClass = /^business$/i.test(tclassRaw) ? 'business' : (/^first( class)?$/i.test(tclassRaw) ? 'first' : 'economy');
            const available = await client.query(
              'SELECT s.id FROM "Seat" s WHERE s."seatClass"=$1 AND s."idAirplane"=(SELECT "idAirplane" FROM "Flight" WHERE id=$2) AND s.id NOT IN (SELECT bs."idSeat" FROM "BookedSeat" bs JOIN "Ticket" t ON t.id=bs."idTicket" WHERE t."idFlight"=$2)',
              [seatClass, flightId]
            );
            if (available.rowCount) {
              seatId = available.rows[Math.floor(Math.random()*available.rowCount)].id;
              await client.query('INSERT INTO "BookedSeat" ("idSeat","idTicket") VALUES ($1,$2)', [seatId, ticketId]);
            }
          }
          if (p.selectedExtras) {
            for (const [extraIdStr, isSel] of Object.entries(p.selectedExtras)) {
              if (isSel) {
                const extraId = Number(extraIdStr);
                const price = await getExtraPrice(extraId, flightId);
                await client.query('INSERT INTO "TicketExtra" ("idTicket","idExtra", price) VALUES ($1,$2,$3)', [ticketId, extraId, price]);
              }
            }
          }
          created.push({ id: ticketId, flightId, seatId, ticketClass: ins.rows[0].ticketClass });
        }
        return created;
      };
      if (passengersFirst && passengersSecond) {
        first = await doPurchaseTx(firstFlightId, passengersFirst);
        second = await doPurchaseTx(secondFlightId, passengersSecond);
      } else {
        // Legacy shape: reuse same list for both flights
        const pax = Array.isArray(passengers) ? passengers : [];
        first = await doPurchaseTx(firstFlightId, pax);
        second = await doPurchaseTx(secondFlightId, pax);
      }
    });

    const all = [...first, ...second];
    return res.status(201).json({
      message: `Biglietti con scalo acquistati con successo! Creati ${all.length} biglietti`,
      tickets: all,
      totalAmount: paymentDetails.totalAmount || 0,
      paymentStatus: 'completed',
      transactionId: `STOPOVER_TXN_${Date.now()}_${firstFlightId}_${secondFlightId}`,
      stopoverInfo: { firstFlightId, secondFlightId, ticketsPerFlight: (passengersFirst ? passengersFirst.length : (Array.isArray(passengers) ? passengers.length : 0)) }
    });
  } catch (e) {
    return res.status(500).json({ error: "Errore durante l'acquisto dei biglietti con scalo: " + e.message });
  }
});

// GET /tickets/passenger/:passengerId
ticketRouter.get('/tickets/passenger/:passengerId', authRequired, async (req, res) => {
  try {
    const { passengerId } = req.params;
    const email = req.user?.sub;
    const p = await query('SELECT id, email FROM "Passenger" WHERE id=$1', [passengerId]);
    if (!p.rowCount) return res.status(404).json({ error: 'Passeggero non trovato' });
    if (p.rows[0].email !== email) return res.status(403).json({ error: 'Non autorizzato ad accedere a questi biglietti' });
    const tickets = await query('SELECT * FROM "Ticket" WHERE "idPassenger"=$1', [passengerId]);
    const out = [];
    for (const t of tickets.rows) {
      const flight = await query('SELECT * FROM "Flight" WHERE id=$1', [t.idFlight]);
      let departureAirport = null, arrivalAirport = null, departureCity = null, arrivalCity = null;
      if (flight.rowCount) {
        const route = await query('SELECT * FROM "Route" WHERE id=$1', [flight.rows[0].idRoute]);
        if (route.rowCount) {
          const depCity = await query('SELECT id, name FROM "City" WHERE id=$1', [route.rows[0].departureCity]);
          const arrCity = await query('SELECT id, name FROM "City" WHERE id=$1', [route.rows[0].arrivalCity]);
          departureCity = depCity.rowCount ? { id: depCity.rows[0].id, name: depCity.rows[0].name } : null;
          arrivalCity = arrCity.rowCount ? { id: arrCity.rows[0].id, name: arrCity.rows[0].name } : null;
          const depAirportRow = await query('SELECT id, name FROM "Airport" WHERE "idCity"=$1 ORDER BY id ASC LIMIT 1', [route.rows[0].departureCity]);
          const arrAirportRow = await query('SELECT id, name FROM "Airport" WHERE "idCity"=$1 ORDER BY id ASC LIMIT 1', [route.rows[0].arrivalCity]);
          departureAirport = depAirportRow.rowCount ? depAirportRow.rows[0] : null;
          arrivalAirport = arrAirportRow.rowCount ? arrAirportRow.rows[0] : null;
        }
      }
      const booked = await query('SELECT "idSeat" FROM "BookedSeat" WHERE "idTicket"=$1', [t.id]);
      let seatInfo = null;
      if (booked.rowCount) {
        const seat = await query('SELECT id, "rowNumber","seatLetter","seatClass" FROM "Seat" WHERE id=$1', [booked.rows[0].idSeat]);
        if (seat.rowCount) seatInfo = { id: seat.rows[0].id, row: seat.rows[0].rowNumber, column: seat.rows[0].seatLetter, class: seat.rows[0].seatClass };
      }
      const extras = await query('SELECT te."idExtra", te.price, e.name, e.description FROM "TicketExtra" te JOIN "Extra" e ON e.id=te."idExtra" WHERE te."idTicket"=$1', [t.id]);
      const extrasData = extras.rows.map(x => ({ id: x.idExtra, name: x.name, description: x.description, price: x.price != null ? Number(x.price) : 0 }));
      const extrasTotal = extrasData.reduce((acc, e) => acc + (typeof e.price === 'number' ? e.price : 0), 0);
      // Compute base price from flight and ticketClass
      let basePrice = 0;
      if (flight.rowCount) {
        const f = flight.rows[0];
        if (t.ticketClass === 'Economy') basePrice = f.economyPrice ? Number(f.economyPrice) : 0;
        else if (t.ticketClass === 'Business') basePrice = f.businessPrice ? Number(f.businessPrice) : 0;
        else if (t.ticketClass === 'First Class') basePrice = f.firstClassPrice ? Number(f.firstClassPrice) : 0;
      }
      const seatSelectionPrice = t.seatSelectionPrice ? Number(t.seatSelectionPrice) : 0;
      const totalPrice = Number(basePrice) + Number(extrasTotal) + Number(seatSelectionPrice);
      out.push({
        id: t.id,
        passenger: { id: p.rows[0].id, email: p.rows[0].email },
        ticketClass: t.ticketClass,
        purchaseDate: new Date(t.purchaseDate).toISOString(),
        flightId: t.idFlight,
        seat: seatInfo,
        extras: extrasData,
        route: { departureCity: departureCity?.name, arrivalCity: arrivalCity?.name, departureAirport: departureAirport?.name, arrivalAirport: arrivalAirport?.name },
      });
    }
    return res.json(out);
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
});

// GET /get/tickets -> tickets of current authenticated passenger
ticketRouter.get('/get/tickets', authRequired, async (req, res) => {
  try {
    const email = req.user?.sub;
    const p = await query('SELECT id, email FROM "Passenger" WHERE email=$1', [email]);
    if (!p.rowCount) return res.status(404).json({ tickets: [] });
    const passengerId = p.rows[0].id;
    const tickets = await query('SELECT * FROM "Ticket" WHERE "idPassenger"=$1 ORDER BY "purchaseDate" DESC', [passengerId]);
    const out = [];
    for (const t of tickets.rows) {
      const flight = await query('SELECT * FROM "Flight" WHERE id=$1', [t.idFlight]);
      let departureAirport = null, arrivalAirport = null, departureCity = null, arrivalCity = null, flightInfo = null;
      if (flight.rowCount) {
        const f = flight.rows[0];
        const route = await query('SELECT * FROM "Route" WHERE id=$1', [f.idRoute]);
        if (route.rowCount) {
          const depCity = await query('SELECT id, name FROM "City" WHERE id=$1', [route.rows[0].departureCity]);
          const arrCity = await query('SELECT id, name FROM "City" WHERE id=$1', [route.rows[0].arrivalCity]);
          departureCity = depCity.rowCount ? depCity.rows[0].name : null;
          arrivalCity = arrCity.rowCount ? arrCity.rows[0].name : null;
          const depAirportRow = await query('SELECT id, name FROM "Airport" WHERE "idCity"=$1 ORDER BY id ASC LIMIT 1', [route.rows[0].departureCity]);
          const arrAirportRow = await query('SELECT id, name FROM "Airport" WHERE "idCity"=$1 ORDER BY id ASC LIMIT 1', [route.rows[0].arrivalCity]);
          departureAirport = depAirportRow.rowCount ? depAirportRow.rows[0] : null;
          arrivalAirport = arrAirportRow.rowCount ? arrAirportRow.rows[0] : null;
        }
        // airline and airplane summary for convenience
        const plane = await query('SELECT registration, "idAirline" FROM "Airplane" WHERE registration=$1', [f.idAirplane]);
        let airline = null, airplane = null;
        if (plane.rowCount) {
          airplane = { registration: plane.rows[0].registration, model: 'N/D' };
          const al = await query('SELECT name, "iataCode" FROM "Airline" WHERE id=$1', [plane.rows[0].idAirline]);
          airline = al.rowCount ? { name: al.rows[0].name, iataCode: al.rows[0].iataCode } : null;
        }
        flightInfo = {
          flightCode: f.flightCode,
          departureRealTime: new Date(f.departureRealTime).toISOString(),
          arrivalRealTime: new Date(f.arrivalRealTime).toISOString(),
          route: {
            departureCity: departureCity,
            arrivalCity: arrivalCity,
            departureAirport: departureAirport?.name || null,
            arrivalAirport: arrivalAirport?.name || null
          },
          airline,
          airplane
        };
      }
      const booked = await query('SELECT "idSeat" FROM "BookedSeat" WHERE "idTicket"=$1', [t.id]);
      let seatInfo = null;
      if (booked.rowCount) {
        const seat = await query('SELECT id, "rowNumber","seatLetter","seatClass" FROM "Seat" WHERE id=$1', [booked.rows[0].idSeat]);
        if (seat.rowCount) seatInfo = { id: seat.rows[0].id, rowNumber: seat.rows[0].rowNumber, seatLetter: seat.rows[0].seatLetter, seatClass: seat.rows[0].seatClass };
      }
      const extras = await query('SELECT te."idExtra", te.price, e.name, e.description FROM "TicketExtra" te JOIN "Extra" e ON e.id=te."idExtra" WHERE te."idTicket"=$1', [t.id]);
      const extrasData = extras.rows.map(x => ({ id: x.idExtra, name: x.name, description: x.description, price: x.price != null ? Number(x.price) : 0 }));
      const extrasTotal = extrasData.reduce((acc, e) => acc + (typeof e.price === 'number' ? e.price : 0), 0);
      let basePrice = 0;
      if (flight.rowCount) {
        const f = flight.rows[0];
        if (t.ticketClass === 'Economy') basePrice = f.economyPrice ? Number(f.economyPrice) : 0;
        else if (t.ticketClass === 'Business') basePrice = f.businessPrice ? Number(f.businessPrice) : 0;
        else if (t.ticketClass === 'First Class') basePrice = f.firstClassPrice ? Number(f.firstClassPrice) : 0;
      }
      const seatSelectionPrice = t.seatSelectionPrice ? Number(t.seatSelectionPrice) : 0;
      out.push({
        id: t.id,
        flightCode: flightInfo?.flightCode || 'N/A',
        purchaseDate: new Date(t.purchaseDate).toISOString(),
        ticketClass: t.ticketClass,
        departure: departureCity,
        arrival: arrivalCity,
        departureRealTime: flightInfo?.departureRealTime || null,
        arrivalRealTime: flightInfo?.arrivalRealTime || null,
        price: basePrice,
        status: 'active',
        passengerFirstName: t.passengerFirstName,
        passengerLastName: t.passengerLastName,
        seat: seatInfo,
        extras: extrasData,
        flight: flightInfo,
        seatSelectionPrice: t.seatSelectionPrice ? Number(t.seatSelectionPrice) : 0,
        isSeatManuallySelected: !!t.isSeatManuallySelected,
      });
    }
    return res.json({ tickets: out });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
});
