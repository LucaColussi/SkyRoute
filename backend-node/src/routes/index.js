import { Router } from 'express';
import { authRouter } from './auth.js';
import { airlineRouter } from './airline.js';
import { airplaneRouter } from './airplane.js';
import { airportsRouter } from './airports.js';
import { cityRouter } from './city.js';
import { flightRouter } from './flight.js';
import { airlineRoutesRouter } from './routes.js';
import { extraRouter } from './extra.js';
import { ticketRouter } from './ticket.js';
import { adminRouter } from './admin.js';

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
