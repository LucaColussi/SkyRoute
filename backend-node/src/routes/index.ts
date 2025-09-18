import { Router } from 'express';
import { authRouter } from './auth.ts';
import { airlineRouter } from './airline.ts';
import { airplaneRouter } from './airplane.ts';
import { airportsRouter } from './airports.ts';
import { cityRouter } from './city.ts';
import { flightRouter } from './flight.ts';
import { airlineRoutesRouter } from './routes.ts';
import { extraRouter } from './extra.ts';
import { ticketRouter } from './ticket.ts';
import { adminRouter } from './admin.ts';

export function buildRoutes() {
  const r = Router();
  r.use(authRouter);
  r.use(airlineRouter);
  r.use(airplaneRouter);
  r.use(airportsRouter);
  r.use(cityRouter);
  r.use(flightRouter);
  r.use(airlineRoutesRouter);
  r.use(extraRouter);
  r.use(ticketRouter);
  r.use(adminRouter);
  return r;
}
