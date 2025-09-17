# SkyRoute — TAW Individual Report (a.y. 2024/2025)

Author: Tommaso D’Este (matricola: 900772)

---

## Introduction (common brief)
This exam project is a web application with a Node.js REST backend and an Angular single‑page application (SPA). It lets users search for flights and buy tickets.

Two user types:
- Airlines: manage airplanes, routes, and flights; set prices; view statistics (passengers, revenue, most requested routes).
- Passengers: search trips (up to 1 stopover with at least 2 hours), sort by cost or duration, choose seats, and add extras (e.g., baggage, extra legroom).

Flight search is public; all other actions require login. Each part (Backend, Database, Front‑end) runs in its own Docker container. The backend loads test data at startup to simplify the exam.

---

## System Architecture
- Backend: Node.js + Express, JWT auth, PostgreSQL via `pg`. SQL is written directly with a small transaction helper. CORS is restricted to dev origins.
- Database: PostgreSQL 13; schema, indexes, and triggers come from `backend/init.sql` at container startup.
- Frontend: Angular SPA (standalone components, Tailwind). It consumes the REST APIs and protects routes with guards.
- Containerization: `docker-compose.yml` runs `frontend`, `backend-node` (TAW), and `db`.
- Ports: frontend `:4200`, backend `:5001` (container `5000`), Postgres `:5433`.

Runtime flow
1) Angular calls public endpoints (cities, flights).
2) On login/register, the backend returns an access token (Bearer) and sets a refresh cookie.
3) Authenticated actions (tickets, airline management) validate JWT.
4) The database enforces strong rules (FKs, unique keys, trigger for seat booking).

---

## Data Model
Relational model: cities and airports; airlines with airplanes and configurations; routes and flights; passengers, tickets and booked seats; extras (baggage, seat options) linked in different contexts with a clear price rule.

ER diagram (conceptual)

![SkyRoute ER Diagram](SkyRouteConceptualModel.drawio.svg)

<img src="SkyRouteConceptualModel.drawio.svg" alt="SkyRoute ER Diagram" style="max-width: 100%; height: auto;" />

Relational schema (logical)

![SkyRoute Relational Schema](SkyRouteRelational.drawio.svg)

<img src="SkyRouteRelational.drawio.svg" alt="SkyRoute Relational Schema" style="max-width: 100%; height: auto;" />

Key constraints (from `backend/init.sql`)
- Uniqueness: `Airline.email`, `Airline.iataCode`, `Airline.icaoCode`, `Flight.flightCode`, `Seat(idAirplane,rowNumber,seatLetter)`, plus composite uniques in association tables.
- Checks: non‑negative prices; arrival time must be ≥ departure.
- Foreign keys: on all relations to keep data consistent.
- Indexes: on common filters/joins (City.name, Airplane.idAirline, Flight price fields, Ticket FKs).
- Trigger: prevents double booking of the same seat on the same flight.

Modeling notes
- Seat classes are defined by rows in `AirplaneConfiguration`, then real seats are created in `Seat` when the airplane is configured.
- Extras are generic (`Extra`) and get their price from the most specific context: Flight → Airline → Airport → 0.

---

## REST APIs (selected, with examples)
Base URL: `http://localhost:5001`
All endpoints below are implemented in `backend-node/src/routes/*.js` and wired in `routes/index.js`.

Authentication
- POST `/register` → register passenger. Body: `{ firstName, lastName, email, password, birthDate }`. Returns `access_token` and sets refresh cookie.
- POST `/login` → passenger or airline login. Body: `{ email, password }`. Returns `user` and `access_token` + refresh cookie.
- POST `/refresh` → returns new `{ access_token }` (expects refresh cookie).
- POST `/logout` → clears refresh cookie.
- GET `/get/user` → current user profile (JWT required).
- GET `/verify-token` → JWT validity check (JWT required).

Airline onboarding and admin
- POST `/register-airline` → self‑request (status `pending`).
- POST `/admin/airlines` → admin invites airline with temporary password, status `pending`.
- PUT `/airline/first-login/change-password` → airline sets new password and becomes `accepted` (JWT required).
- GET `/airlines/pending` → list pending airlines.
- PUT `/airlines/:airlineId/approve|deny` → change status.
- DELETE `/admin/users/:email` → admin deletes passenger and dependent data (JWT required).

Catalog and search
- GET `/public/cities?search=...` → cities with first airport name.
- GET `/public/flights` → public flight search. Query: `departureCity, arrivalCity, minPrice, maxPrice, airlineCode`.
- GET `/public/flights/:flightCode|/id/:flightId` → flight details.
- GET `/public/airplane/:registration/seats?flightId=...` → seat map with booked flags and class prices.
- GET `/public/flights/:flightCode/extras` → resolved extras for that flight with source and price.

Airline management (JWT airline, accepted)
- Airplanes: `GET/POST/PUT/DELETE /airline/airplanes`, and `POST /airline/airplanes/with-config` to create airplane + config + generated seats.
- Routes: `GET /airline/routes`, `POST /airline/routes` (associate or create+associate), `DELETE /airline/routes/:airlineRouteId`.
- Flights: `GET /airline/flights`, `POST /airline/flights`, `PUT /airline/flights/:flightCode`, `DELETE /airline/flights/:flightCode`, `GET /airline/routes/:routeId/previous-flight-code`.
- Extras: `GET/POST/PUT/DELETE /airline/extras`, `PUT /airline/manual-seat-selection-price`, `GET /airline/manual-seat-selection-price`, and per‑flight association `GET/POST /airline/flights/:flightCode/extras`.

Tickets (JWT passenger)
- POST `/tickets/purchase` → single‑flight purchase with seat auto/manual assignment and extras. Body example:
```
{
  "flightId": 12,
  "passengers": [
    {
      "firstName": "Ada",
      "lastName": "Lovelace",
      "ticketClass": "Business",
      "assignedSeatId": 345,
      "isSeatManuallySelected": true,
      "seatSelectionPrice": 9.99,
      "selectedExtras": { "4": true, "6": true }
    }
  ],
  "paymentDetails": { "cardNumber": "4242424242424242", "cardHolderName": "ADA L.", "totalAmount": 199.99 }
}
```
- POST `/tickets/purchase-stopover` → two‑flight purchase. Supports flat or nested payload with `stopoverData`.
- GET `/get/tickets` or `/tickets/passenger/:passengerId` → tickets of current/specified passenger with seat, extras, and computed totals.

Notes on validation and errors
- JWT middleware rejects missing/invalid tokens with 401.
- Business rules enforced in SQL and application checks (e.g., unique flight codes, route ownership, non‑deletable resources with dependent rows).

---

## Authentication and Security
- JWT access tokens in `Authorization: Bearer ...`; refresh token stored as HttpOnly cookie. Access validity 24h; refresh validity 30 days.
- Passwords hashed with `bcryptjs`.
- CORS: allowed dev origins only; refresh uses cookies; APIs use Bearer.
- Roles: passenger, airline, and admin (first admin created programmatically). Airline actions require `requestStatus = accepted`.

---

## Angular Front End (components, services, routes)
- Components: `home`, `login`, `register`, `flights` (search/list), `seats`, `seats-selection`, `luggages`, `payment`, `user-page` (tickets), `airline-dashboard` (airplanes, routes, flights, extras, stats), `stopover-booking`, `first-login-password-change`; plus reusable `components/city-autocomplete`.
- Services: `auth.service` (session, tokens, tickets), `airline.service` (airline CRUD, routes, flights, extras, airports/cities), `admin.service`.
- Routing: see `src/app/app.routes.ts` for guards (`AdminGuard`, `NonAdminGuard`) and route map. Guards rely on JWT and backend validation.
- UI: Tailwind CSS, reactive forms, debounced city autocomplete.

---

## Example Workflows
Passenger search and purchase (single flight)
1) Anonymous user searches: `GET /public/cities`, `GET /public/flights?departureCity=Venice&arrivalCity=Paris`.
2) Login: `POST /login` → returns `access_token` + refresh cookie.
3) Seat map: `GET /public/airplane/{registration}/seats?flightId=...`.
4) Purchase: `POST /tickets/purchase` with passengers, class, extras. Backend ensures unique seat assignment and resolves extras pricing.

Passenger purchase with stopover
- Two sequential purchases inside a single request using `/tickets/purchase-stopover` with nested payload (first/second flight) and independent seat choices.

Airline management
- Add airplane with config and generated seats: `POST /airline/airplanes/with-config`.
- Associate route: `POST /airline/routes` (existing `idRoute` or `{ departureCityId, arrivalCityId }`).
- Create flight: `POST /airline/flights` with class prices. Previous flight code suggestion helps continuity.
- Extras: `PUT /airline/manual-seat-selection-price`; associate extras to flights `POST /airline/flights/:flightCode/extras`.

Admin maintenance
- Delete user (and dependent rows in one TX): `DELETE /admin/users/:email`.

---

## My Contributions (Tommaso D’Este)
I mainly built the Node/Express backend and validated the data model. I also kept the API shapes stable for the Angular team. Here is what I did, why, and the impact, in clear English.

Goals I set
- Keep the code simple to read and safe to run.
- Put key rules into the database so they always hold.
- Return clean JSON to the UI: numbers and ISO dates.

Backend structure (what and why)
- Grouped endpoints by feature: `auth`, `airline`, `airplane`, `flight`, `routes` (airline↔route), `extra`, `ticket`, `admin` in `backend-node/src/routes/`. This mirrors the UI and speeds up work.
- Auth middleware (`middleware/auth.js`) parses the Bearer token and sets `req.user`. Controllers focus on business logic.
- Airline guard (`utils/airline.js`) checks that an airline is “accepted” before management actions. One helper, reused everywhere.

Database access and transactions
- Small DB wrapper in `db.js` with `withTransaction(fn)`. Used for:
  - Creating an airplane with configuration and generating all seats in one safe block.
  - Purchasing tickets (single flight and stopover) to avoid partial writes.
  - Admin delete user, removing dependent rows in the correct order.
- All SQL is parameterized. I normalize numbers and dates before returning JSON to avoid surprises in the UI.

Integrity, ownership, and errors
- Strong rules in the DB: unique flight codes, foreign keys, and a trigger that prevents booking the same seat twice on a flight.
- Ownership: a company can manage only its airplanes, routes, and flights. I return clear 403/400 errors with simple text.
- Safe deletes: before deleting airplanes/routes I check that no flights or tickets depend on them.

Seats and extras (design, trade‑offs)
- Seat map endpoint returns rows with booked flags and per‑class prices for that flight. The UI can draw the cabin with one request.
- Manual seat selection is an Extra (“Selezione posto manuale”). Price resolution is always: Flight → Airline → Airport → 0. The same helper is reused everywhere for consistency.
- If the user does not choose a seat, I assign a random free seat in the chosen class. It is simple and good for the exam scope. The DB trigger protects against race conditions.

Stopover purchases (my approach)
- The endpoint accepts a flat or a nested payload. I map data into two purchases inside a single request, reusing the same validation and price logic for both segments.
- Seat choices and extras are per segment. If no seat is selected on a segment, auto‑assignment runs only for that segment.

Admin operations
- Implemented `DELETE /admin/users/:email`. It deletes TicketExtras → BookedSeats → Tickets → Bookings → Passenger in one transaction and returns counts. Admins can see exactly what was removed.

Authentication and security
- Login issues an access token (Bearer) and sets an HttpOnly refresh cookie. Refresh returns a new token. Passwords use `bcryptjs`.
- CORS is limited to our local dev origins to keep behavior predictable.

What I would improve next
- Add pagination and better filters to public flight search.
- Add rate limiting to auth endpoints.
- Strengthen tests around ticket purchase edge cases and airline/flight delete rules.

---

## How to Run (quick)
- Full stack: `docker-compose --profile TAW up --build` → Angular at `http://localhost:4200`, backend at `http://localhost:5001`, DB at `localhost:5433`.
- Frontend dev: `cd frontend && npm ci && npm start`.
- Backend dev: `cd backend-node && npm ci && npm run dev` (requires `DATABASE_URL` and `JWT_SECRET_KEY`).

The DB is bootstrapped by `backend/init.sql` with schema, constraints, and seed data (users, airlines, flights).

---

## Appendix — API JSON Examples
Login response
```
{
  "message": "Login completed",
  "user": { "id": 1, "email": "user@example.com", "type": "passenger" },
  "access_token": "<JWT>"
}
```
Public flight example
```
{
  "id": 12,
  "flightCode": "AI0123",
  "departureCity": "Venice",
  "arrivalCity": "Paris",
  "departureRealTime": "2025-05-30T08:10:00.000Z",
  "arrivalRealTime": "2025-05-30T09:40:00.000Z",
  "economyPrice": 89.99,
  "businessPrice": 169.00,
  "firstClassPrice": 249.00,
  "airline": { "name": "Air Italia", "iataCode": "AI" }
}
```
Ticket purchase response (single flight)
```
{
  "message": "Biglietti acquistati con successo",
  "tickets": [ { "id": 101, "flightId": 12, "seatId": 345, "ticketClass": "Business" } ],
  "totalAmount": 199.99,
  "paymentStatus": "completed",
  "transactionId": "TXN_..."
}
```

