# SkyRoute — TAW (a.y. 2024/2025)


Author: Luca Colussi (matricola: 901150)


## 1. System Architecture
- **Backend (Node.js + Express)** — inside `backend-node/` there are small JavaScript modules, each responsible for a group of routes. Utility functions attach the JWT token to requests and send queries to PostgreSQL through the `pg` driver.
- **Database (PostgreSQL 13)** — when the project starts, `backend/init.sql` creates the tables, configures the safeguards, and loads sample data so everyone can navigate the same dataset.
- **Frontend (Angular and Tailwind)** — the client side is written in Angular: it talks to the backend, stores the signed-in user in the browser, and at every navigation step checks whether that user is allowed to open a given page.
- **Container orchestration** — `docker-compose.yml` launches `frontend`, `backend-node`, and `db`. Once they are up, you can open the web interface on port 4200, call the API on 5001, and connect to PostgreSQL on 5433.


**Runtime flow in simple words**
1. When someone logs in or registers, the backend answers with a token plus a refresh cookie, and the browser takes care of storing them for the next calls.
2. Pages that require authentication (airline dashboard, checkout, admin) include that token in every request; the backend checks it and rejects users who do not match the required role.
3. PostgreSQL keeps the data coherent with its constraints and triggers, so even an external client would have to respect the same business rules.


## 2. Data Model
The system uses a PostreSQL relational database with the following key entities and relationships :

![SkyRoute Conceptual Model](SkyRouteConceptualModel.drawio.svg)

### Key relationships (from `backend/init.sql`)
- `City` -> `Airport`: every airport references an existing city (`Airport.idCity`), so routes always depart from and arrive in a valid location.
- `Airline` owns its fleet and layouts (`AirplaneConfiguration.idAirplane`, `Seat.idAirplane`), ensuring aircraft, configurations, and seats remain scoped to the carrier.
- `Route` links departure and arrival cities (two FKs to `City`) and is published to airlines via the bridge table `AirlineRoute`, which keeps the airline-route pair unique.
- `Flight` ties a route to a concrete aircraft (`Flight.idRoute`, `Flight.idAirplane`) and stores fare classes; `FlightExtra` extends the services available on specific departures.
- `Passenger` creates bookings (`Booking`) and tickets (`Ticket`): tickets keep a reference to the chosen flight (`idFlight`) and optionally to the parent booking (`idBooking`).
- `Ticket` -> `Seat`: `BookedSeat` binds a seat to a ticket and, through triggers, guarantees the seat belongs to the aircraft of that flight and cannot be double-booked.
- Extras management: `AirlineExtra`, `AirportExtra`, `FlightExtra`, and `TicketExtra` bridge airlines, airports, flights, and tickets with the shared `Extra` catalog to keep ancillary services consistent.

## 3. REST Endpoints

### Authentication (`authRouter`)
- `POST /test` – health probe to verify the service is alive. Auth: none.
- `POST /register` – create a passenger account and return JWT + refresh cookie. Auth: none.
- `POST /login` – authenticate passenger or airline credentials and issue tokens. Auth: none.
- `POST /refresh` – exchange the HttpOnly refresh cookie for a fresh access token. Auth: refresh cookie.
- `POST /logout` – clear the refresh cookie and invalidate the browser session. Auth: none.
- `GET /get/user` – retrieve the current user profile (passenger or airline). Auth: passenger or airline JWT.
- `GET /verify-token` – simple token validity check used by the frontend guard. Auth: passenger or airline JWT.
- `OPTIONS /login`, `/refresh`, `/logout`, `/get/user`, `/verify-token` – CORS preflight support for the matching endpoints. Auth: none.

### Airlines (`airlineRouter`)
- `GET /public/airlines` – list accepted airlines for search/autocomplete. Auth: none.
- `GET /airlines/pending` – fetch airline registration requests awaiting review. Auth: none (admin UI consumes it).
- `PUT /airlines/:airlineId/approve` – mark a pending airline as accepted. Auth: none in code (expected to be admin-only).
- `PUT /airlines/:airlineId/deny` – reject a pending airline and block access. Auth: none in code (expected to be admin-only).
- `POST /admin/airlines` – create an airline on behalf of staff with a temporary password. Auth: none in code (admin workflow).
- `PUT /airline/first-login/change-password` – let a pending airline set a new password on first login. Auth: airline JWT (pending status required).
- `GET /airline/statistics/flights` – aggregated flight/ticket KPIs for the logged-in airline. Auth: airline JWT + accepted status.
- `GET /airline/statistics/revenue` – revenue report broken down by flight, class, extras, and month. Auth: airline JWT + accepted status.
- `POST /register-airline` – submit a self-service airline signup request (enters `pending`). Auth: none.

### Airplanes (`airplaneRouter`)
- `GET /airline/airplanes` – list the carrier fleet with optional configuration info. Auth: airline JWT + accepted status.
- `POST /airline/airplanes` – add a bare airplane to the fleet. Auth: airline JWT + accepted status.
- `POST /airline/airplanes/with-config` – add an airplane and generate cabin configuration and seats transactionally. Auth: airline JWT + accepted status.
- `PUT /airline/airplanes/:registration` – update the airplane model. Auth: airline JWT + accepted status.
- `DELETE /airline/airplanes/:registration` – remove an airplane that has no scheduled flights. Auth: airline JWT + accepted status.
- `GET /public/airplane/:registration/seats` – expose seat map (and prices/booked seats when `flightId` is provided). Auth: none.

### Airports (`airportsRouter`)
- `GET /airports` – list airports with their city reference. Auth: none.
- `POST /airports` – create a new airport bound to an existing city. Auth: none (admin console call).
- `GET /cities/:cityId/airports` – list airports for a specific city. Auth: none.

### Cities (`cityRouter`)
- `GET /public/cities` – search or list cities with a representative airport. Auth: none.
- `GET /cities` – admin-oriented listing with optional search. Auth: none.
- `POST /cities` – insert a new city (duplicate names are rejected). Auth: none.

### Extras (`extraRouter`)
- `GET /airports/:airportId/extras` – list extras configured for a given airport. Auth: none.
- `GET /airline/manual-seat-selection-price` – fetch the manual seat selection price for the logged-in airline. Auth: airline JWT + accepted status.
- `PUT /airline/manual-seat-selection-price` – set or update the airline’s manual seat selection price. Auth: airline JWT + accepted status.
- `GET /airline/extras` – show extras already associated with the airline and the remaining catalog. Auth: airline JWT + accepted status.
- `POST /airline/extras` – create a new extra and associate it to the airline. Auth: airline JWT + accepted status.
- `PUT /airline/extras/:extraId` – update the price/details of an airline extra. Auth: airline JWT + accepted status.
- `DELETE /airline/extras/:extraId` – remove an airline extra association (only if not in use). Auth: airline JWT + accepted status.
- `GET /airline/flights/:flightCode/extras` – list extras already attached to a specific flight. Auth: airline JWT + accepted status.
- `POST /airline/flights/:flightCode/extras` – attach an extra to a flight owned by the airline. Auth: airline JWT + accepted status.
- `DELETE /airline/flights/:flightCode/extras/:extraId` – detach an extra from a flight. Auth: airline JWT + accepted status.
- `POST /airports/:airportId/extras` – add or link an extra to an airport with a price. Auth: none (admin workflow).
- `PUT /airports/:airportId/extras/:extraId` – update the airport-specific price. Auth: none (admin workflow).
- `DELETE /airports/:airportId/extras/:extraId` – remove an airport-extra association. Auth: none (admin workflow).
- `GET /airport/extras` – list airport extras with the minimum configured price. Auth: none.
- `GET /public/flights/:flightCode/extras` – aggregate extras available for a flight (flight, airline, airport sources). Auth: none.
- `POST /airline/extras/associate/:extraId` – attach an existing catalog extra to the airline with a price. Auth: airline JWT + accepted status.
- `DELETE /airline/extras/dissociate/:extraId` – remove an extra from the airline if it has no purchased instances. Auth: airline JWT + accepted status.

### Flights (`flightRouter`)
- `GET /airline/flights` – list flights operated by the logged-in airline with route metadata. Auth: airline JWT + accepted status.
- `GET /airline/routes/:routeId/previous-flight-code` – suggest the next flight code for a route. Auth: airline JWT + accepted status.
- `PUT /airline/flights/:flightCode` – update timings, aircraft, route, or pricing for a flight. Auth: airline JWT + accepted status.
- `GET /public/flights` – search flights with filters (cities, price range, airline code). Auth: none.
- `POST /airline/flights` – create a new flight on a registered route using a fleet aircraft. Auth: airline JWT + accepted status.
- `DELETE /airline/flights/:flightCode` – delete a flight with no issued tickets. Auth: airline JWT + accepted status.
- `GET /public/flights/id/:flightId` – retrieve flight details by identifier. Auth: none.
- `GET /public/flights/:flightCode` – retrieve flight details by code. Auth: none.
- `GET /public/flights/:flightCode/airplane` – expose the airplane configuration linked to the flight. Auth: none.

### Routes (`airlineRoutesRouter`)
- `GET /airline/routes` – list the routes associated with the airline. Auth: airline JWT + accepted status.
- `POST /airline/routes` – associate (or create and then associate) a route to the airline. Auth: airline JWT + accepted status.
- `DELETE /airline/routes/:airlineRouteId` – remove a route association when no flights use it. Auth: airline JWT + accepted status.

### Tickets (`ticketRouter`)
- `POST /tickets/purchase` – purchase tickets for one flight, handling seat assignment and extras. Auth: passenger JWT.
- `POST /tickets/purchase-stopover` – purchase a stopover itinerary covering two flights in one transaction. Auth: passenger JWT.
- `GET /tickets/passenger/:passengerId` – list tickets for a specific passenger (self only). Auth: passenger JWT.
- `GET /get/tickets` – list tickets for the authenticated passenger (ordered by purchase date). Auth: passenger JWT.

### Admin (`adminRouter`)
- `DELETE /admin/users/:email` – remove a passenger and all related data (admin-only). Auth: admin passenger JWT.
- `GET /admin/users/:email/exists` – check if a passenger with the given email exists. Auth: admin passenger JWT.


---


## 4. Authentication & Security Management
SkyRoute relies on stateless JWTs backed by a refresh cookie so users stay signed in without keeping server-side sessions. Credentials never leave the backend: passwords are hashed with `bcryptjs`, and the resulting digest is stored in PostgreSQL.

**Token lifecycle**
- On registration or login the API returns an access token in the body and drops a `refresh_token` HttpOnly cookie (30-day lifetime, secure and SameSite-configurable).
- The Angular `AuthInterceptor` forwards the access token through the `Authorization: Bearer` header; when it expires the UI silently calls `POST /refresh` using the cookie to obtain a new token.
- Logout wipes the cookie, while the frontend also clears cached profile data to avoid stale privileges.

**Authentication workflow**
1. Public visitors can browse flights and cities anonymously. As soon as they log in, the frontend stores the access token in memory and starts attaching it to every protected call.
2. Before allowing privileged actions, guards hit `GET /get/user` to retrieve the canonical profile (passenger, admin passenger, or airline) and cache it in the client store.
3. Airline dashboards invoke `ensureAirlineAccepted` server-side, so pending or denied carriers are blocked even if the UI state is tampered with.
4. Passengers triggering tickets or profile operations must present a valid token; the backend rejects mismatched identities (for example, fetching another passenger’s tickets) with 403.

**Role & security enforcement**
- Angular route guards (`AdminGuard`, `NonAdminGuard`, airline gate) and backend helpers ensure that only the proper role can reach admin deletions, airline management, or passenger-only flows.
- Sensitive endpoints (airline stats, extras management, ticket purchases) re-check ownership in SQL queries, providing defense in depth against forged requests.
- Password changes for airlines on first login trigger a forced `requestStatus` transition, preventing reuse of temporary credentials.

## 5. Frontend Architecture Snapshot
- **Components**: search and filters (`flights`), seats and stopover flows (`seats`, `seats-selection`, `stopover-booking`), extras (`luggages`), checkout (`payment`), ticket area (`user-page`), airline dashboards (airplanes, routes, flights, extras, stats), onboarding (`first-login-password-change`), plus shared widgets like `city-autocomplete`.
- **Services**: `auth`, `flight`, `search`, `price`, `airline`, `admin`, and guards/interceptors for auth propagation.
- **State handling**: search parameters and seat selections persist via localStorage to support multi-step flows and demo fallback data. Tailwind powers responsive layouts, while reactive forms manage validation.


## 6. Application Workflow 

### Example Walkthroughs

 - Airline management workflow

    Whenever the user logs in as an airline manager he will be presented with the airline dashboard and the following workflow :

    #### Statistics
    <p align="center"><img src="Screenshots/Statistics.png" alt="Airline statistics dashboard" width="720" /></p>

    #### Aircraft managment
    <p align="center"><img src="Screenshots/Management.png" alt="Airline management hub" width="720" /></p>
    <p align="center"><img src="Screenshots/Management2.png" alt="Airline management secondary view" width="720" /></p>

    #### Routes
    <p align="center"><img src="Screenshots/Routes.png" alt="Routes configuration screen" width="720" /></p>

    #### Flights
    <p align="center"><img src="Screenshots/Flights.png" alt="Flights publishing screen" width="720" /></p>

    #### Extras
    <p align="center"><img src="Screenshots/Extras.png" alt="Extras catalog management" width="720" /></p>

- User workflow

    Whenever a guest/user opens the website they start on the public landing page. The only functionality available in this page is searching flights

    #### HomePage
    <p align="center"><img src="Screenshots/Home.png" alt="Home landing page" width="720" /></p>

    #### Flights searching page
    <p align="center"><img src="Screenshots/Search.png" alt="Flight search with filters" width="720" /></p>

    #### Seats Selection (either manually or casually)
    <p align="center"><img src="Screenshots/Seats.png" alt="Seat selection step" width="720" /></p>

    #### Choose extras
    <p align="center"><img src="Screenshots/Choose.png" alt="Extras selection modal" width="720" /></p>

    #### Payment
    <p align="center"><img src="Screenshots/Payment.png" alt="Payment confirmation screen" width="720" /></p>

    #### Resume
    <p align="center"><img src="Screenshots/Resume.png" alt="Ticket resume page" width="720" /></p>

- Admin workflow

    The admin user will be able to manage the users and the airline. The admin panel have to possibility to add airlines, see airports extras, see all the cities in the database, add airports and manage their extras and delete users.

    <p align="center"><img src="Screenshots/Admin1.png" alt="Admin management panel" width="720" /></p>

    #### Airline management

    When the admin registers a new airline has the possibility to add all the features and a temporary password of the airline, and whenever the airline will receive their credentials after the first login will have to create a personal and confidential password.
    <p align="center"><img src="Screenshots/Admin2.png" alt="Admin user maintenance panel" width="720" /></p>
   
