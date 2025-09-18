import { Router } from 'express';
import { authRouter } from './auth';
import { airlineRouter } from './airline';
import { airplaneRouter } from './airplane';
import { airportsRouter } from './airports';
import { cityRouter } from './city';
import { flightRouter } from './flight';
import { airlineRoutesRouter } from './routes';
import { extraRouter } from './extra';
import { ticketRouter } from './ticket';
import { adminRouter } from './admin';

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
