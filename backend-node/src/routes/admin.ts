import express, { Request, Response, Router } from 'express';

// Importing from JS modules; keep .js extension for ESM compatibility post-compile
import { query, withTransaction } from '../db.ts';
import { authRequired } from '../middleware/auth.ts';

// authRequired augments req with a user payload; define a local type for it
type JwtUser = { sub?: string };
type AuthRequest = Request & { user?: JwtUser };

export const adminRouter: Router = express.Router();

async function requireAdmin(req: AuthRequest): Promise<boolean> {
  const email = (req.user?.sub || '').trim();
  const r = await query(
    'SELECT id FROM "Passenger" WHERE LOWER(email)=LOWER($1) AND "isAdmin"=true',
    [email]
  );
  return r.rowCount > 0;
}

// DELETE /admin/users/:email
adminRouter.delete('/admin/users/:email', authRequired as any, async (req: AuthRequest, res: Response) => {
  try {
    // authRequired is assumed to be applied at the app level; validate admin here
    if (!(await requireAdmin(req)))
      return res.status(403).json({ error: 'Accesso negato: privilegi admin richiesti' });

    const email = (req.params.email || '').trim();
    const passenger = await query(
      'SELECT id, "isAdmin" FROM "Passenger" WHERE LOWER(email)=LOWER($1)',
      [email]
    );
    if (!passenger.rowCount)
      return res.status(404).json({ message: 'Utente non trovato', deleted: false });
    if (passenger.rows[0].isAdmin)
      return res.status(400).json({ error: 'Non è possibile eliminare un utente admin' });

    const pid: number = passenger.rows[0].id;
    const counts: { bookedSeats: number; ticketExtras: number; tickets: number; bookings: number; passenger: number } = {
      bookedSeats: 0,
      ticketExtras: 0,
      tickets: 0,
      bookings: 0,
      passenger: 0,
    };

    await withTransaction(async (client: any) => {
      const bs = await client.query(
        'DELETE FROM "BookedSeat" WHERE "idTicket" IN (SELECT id FROM "Ticket" WHERE "idPassenger"=$1) RETURNING id',
        [pid]
      );
      counts.bookedSeats = bs.rowCount;

      const te = await client.query(
        'DELETE FROM "TicketExtra" WHERE "idTicket" IN (SELECT id FROM "Ticket" WHERE "idPassenger"=$1) RETURNING id',
        [pid]
      );
      counts.ticketExtras = te.rowCount;

      const t = await client.query('DELETE FROM "Ticket" WHERE "idPassenger"=$1 RETURNING id', [pid]);
      counts.tickets = t.rowCount;

      const b = await client.query('DELETE FROM "Booking" WHERE "idPassenger"=$1 RETURNING id', [pid]);
      counts.bookings = b.rowCount;

      const p = await client.query('DELETE FROM "Passenger" WHERE id=$1 RETURNING id', [pid]);
      counts.passenger = p.rowCount;
    });

    return res.json({ message: 'Utente eliminato con successo', deleted: true, counts });
  } catch (e: any) {
    return res.status(500).json({ error: `Errore durante l'eliminazione: ${e.message}` });
  }
});

// GET /admin/users/:email/exists
adminRouter.get('/admin/users/:email/exists', authRequired as any, async (req: AuthRequest, res: Response) => {
  try {
    if (!(await requireAdmin(req)))
      return res.status(403).json({ error: 'Accesso negato: privilegi admin richiesti' });

    const email = (req.params.email || '').trim();
    const r = await query('SELECT 1 FROM "Passenger" WHERE LOWER(email)=LOWER($1)', [email]);
    return res.json({ email, exists: r.rowCount > 0 });
  } catch (e: any) {
    return res.status(500).json({ error: `Errore durante la verifica: ${e.message}` });
  }
});
