import express, { Request, Response, Router } from 'express';
import bcrypt from 'bcryptjs';
import cookieParser from 'cookie-parser';
import { query } from '../db';
import { authRequired, issueTokens } from '../middleware/auth';

export const authRouter: Router = express.Router();

// Ensure cookie parser on this router
authRouter.use(cookieParser());

authRouter.post('/test', (_req: Request, res: Response) => {
  return res.status(200).json({ message: 'Test completato con successo' });
});

authRouter.post('/register', async (req: Request, res: Response) => {
  try {
    const { firstName, lastName, email, password, birthDate } = (req.body || {}) as Record<string, any>;
    for (const f of ['firstName', 'lastName', 'email', 'password', 'birthDate']) {
      if (!(req.body as any)?.[f]) return res.status(400).json({ error: `Il campo ${f} è obbligatorio` });
    }

    const existing = await query('SELECT id FROM "Passenger" WHERE email = $1', [email]);
    if (existing.rowCount > 0) return res.status(400).json({ error: 'Email già registrata' });

    const birth = new Date(birthDate);
    if (isNaN(birth.getTime()) || birth > new Date()) {
      return res.status(400).json({ error: 'Formato data non valido o nel futuro' });
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(String(password), salt);

    const ins = await query(
      'INSERT INTO "Passenger" ("firstName","lastName","email","passwordHash","birthDate") VALUES ($1,$2,$3,$4,$5) RETURNING id, "firstName","lastName",email',
      [firstName, lastName, email, passwordHash, birthDate]
    );
    const user = ins.rows[0];

    const { accessToken, refreshToken } = issueTokens(email);

    res.cookie('refresh_token', refreshToken, {
      httpOnly: true,
      sameSite: (process.env.JWT_COOKIE_SAMESITE || 'Lax') as any,
      secure: (process.env.JWT_COOKIE_SECURE || 'false').toLowerCase() === 'true',
      maxAge: 30 * 24 * 60 * 60 * 1000,
    });

    return res.status(201).json({
      message: 'Registrazione completata con successo',
      user: { id: user.id, firstName: user.firstName, lastName: user.lastName, email: user.email },
      access_token: accessToken,
    });
  } catch (e: any) {
    return res.status(500).json({ error: 'Errore durante la registrazione: ' + e.message });
  }
});

authRouter.post('/login', async (req: Request, res: Response) => {
  try {
    const { email, password } = (req.body || {}) as { email?: string; password?: string };

    // Try passenger
    const p = await query(
      'SELECT id, "firstName","lastName", email, "passwordHash", COALESCE("isAdmin", false) as "isAdmin" FROM "Passenger" WHERE email=$1',
      [email]
    );
    if (p.rowCount > 0) {
      const row: any = p.rows[0];
      const ok = await bcrypt.compare(String(password), row.passwordHash);
      if (!ok) return res.status(401).json({ error: 'Password errata' });
      const { accessToken, refreshToken } = issueTokens(String(email));
      res.cookie('refresh_token', refreshToken, cookieOptions());
      return res.json({
        message: 'Login completato con successo',
        user: { id: row.id, firstName: row.firstName, lastName: row.lastName, email: row.email, type: 'passenger', isAdmin: !!row.isAdmin },
        access_token: accessToken,
      });
    }

    // Try airline
    const a = await query(
      'SELECT id, name, "iataCode","icaoCode", email, "passwordHash","requestStatus" FROM "Airline" WHERE email=$1',
      [email]
    );
    if (a.rowCount > 0) {
      const row: any = a.rows[0];
      if (row.requestStatus === 'denied') return res.status(403).json({ error: 'La tua richiesta di registrazione è stata rifiutata' });
      const ok = await bcrypt.compare(String(password), row.passwordhash || row.passwordHash);
      if (!ok) return res.status(401).json({ error: 'Password errata' });
      const { accessToken, refreshToken } = issueTokens(String(email));
      res.cookie('refresh_token', refreshToken, cookieOptions());
      return res.json({
        message: 'Login completato con successo',
        user: {
          id: row.id,
          name: row.name,
          iataCode: row.iataCode,
          icaoCode: row.icaoCode,
          email: row.email,
          type: 'airline',
          isFirstLogin: row.requestStatus === 'pending',
          requestStatus: row.requestStatus,
        },
        access_token: accessToken,
      });
    }

    return res.status(404).json({ error: 'Email non trovata' });
  } catch (e: any) {
    return res.status(500).json({ error: 'Errore durante il login: ' + e.message });
  }
});

authRouter.options('/login', (_req: Request, res: Response) => res.status(200).json({ message: 'preflight accepted' }));

authRouter.post('/refresh', async (req: Request, res: Response) => {
  try {
    const token = (req as any).cookies?.refresh_token as string | undefined;
    if (!token) return res.status(401).json({ error: 'Token refresh mancante' });
    const secret = process.env.JWT_SECRET_KEY || 'super-secret-key-temporaneo';
    let payload: any;
    try {
      payload = await import('jsonwebtoken').then(({ default: jwt }) => jwt.verify(token, secret));
    } catch {
      return res.status(401).json({ error: 'Token JWT non valido' });
    }
    
    // Verifica che sia un refresh token
    if (payload.type !== 'refresh') {
      return res.status(401).json({ error: 'Token non valido - deve essere un refresh token' });
    }
    
    const identity = payload.sub as string;
    const { accessToken, refreshToken } = issueTokens(identity);
    
    // Imposta il nuovo refresh token come cookie
    res.cookie('refresh_token', refreshToken, cookieOptions());
    
    return res.json({ 
      access_token: accessToken,
      message: 'Token rinnovati con successo'
    });
  } catch (e: any) {
    return res.status(500).json({ error: 'Errore durante il refresh del token: ' + e.message });
  }
});

authRouter.options('/refresh', (_req: Request, res: Response) => res.status(200).json({ message: 'preflight accepted' }));

authRouter.post('/logout', (_req: Request, res: Response) => {
  res.clearCookie('refresh_token');
  return res.json({ message: 'Logout effettuato' });
});

authRouter.options('/logout', (_req: Request, res: Response) => res.status(200).json({ message: 'preflight accepted' }));

authRouter.get('/get/user', authRequired as any, async (req: Request, res: Response) => {
  try {
    const email = (req as any).user?.sub as string | undefined;
    const p = await query(
      'SELECT id, "firstName","lastName", email, "birthDate", COALESCE("isAdmin", false) as "isAdmin" FROM "Passenger" WHERE email=$1',
      [email]
    );
    if (p.rowCount > 0) {
      const u: any = p.rows[0];
      return res.json({
        id: u.id,
        firstName: u.firstName,
        lastName: u.lastName,
        email: u.email,
        birthDate: u.birthDate ? new Date(u.birthDate).toISOString().slice(0, 10) : null,
        type: 'passenger',
        isAdmin: !!u.isAdmin,
      });
    }
    const a = await query(
      'SELECT id, name, "iataCode","icaoCode", country, email, "requestStatus" FROM "Airline" WHERE email=$1',
      [email]
    );
    if (a.rowCount > 0) {
      const u: any = a.rows[0];
      if (u.requestStatus === 'denied') return res.status(403).json({ error: 'La tua richiesta di registrazione è stata rifiutata' });
      return res.json({
        id: u.id,
        name: u.name,
        iataCode: u.iataCode,
        icaoCode: u.icaoCode,
        country: u.country,
        email: u.email,
        type: 'airline',
        isFirstLogin: u.requestStatus === 'pending',
        requestStatus: u.requestStatus,
      });
    }
    return res.status(404).json({ error: 'Utente non trovato' });
  } catch (e: any) {
    return res.status(500).json({ error: 'Errore durante il recupero dei dati: ' + e.message });
  }
});

authRouter.options('/get/user', (_req: Request, res: Response) => res.status(200).json({ message: 'preflight accepted' }));

authRouter.get('/verify-token', authRequired as any, (req: Request, res: Response) => {
  return res.status(200).json({ valid: true, user: (req as any).user?.sub });
});

authRouter.options('/verify-token', (_req: Request, res: Response) => res.status(200).json({ message: 'preflight accepted' }));

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: (process.env.JWT_COOKIE_SAMESITE || 'Lax') as any,
    secure: (process.env.JWT_COOKIE_SECURE || 'false').toLowerCase() === 'true',
    maxAge: 30 * 24 * 60 * 60 * 1000,
  } as any;
}
