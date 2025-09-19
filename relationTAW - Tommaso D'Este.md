# SkyRoute — TAW (a.y. 2024/2025)

<style>
/* Keep headings with the following block (e.g., the image) when printing/exporting to PDF */
h1, h2, h3, h4, h5, h6 {
  page-break-after: avoid;
  break-after: avoid-page;
}

/* Avoid breaking inside images/containers */
img, p img, .keep-with-next {
  page-break-inside: avoid;
  break-inside: avoid;
}

/* Prevent a page break right before the first paragraph after a heading (commonly the centered <p><img .../></p>) */
h1 + p, h2 + p, h3 + p, h4 + p, h5 + p, h6 + p {
  page-break-before: avoid;
  break-before: avoid-page;
}

/* Keep this block glued to the previous element (e.g., a heading) */
.keep-with-previous {
  page-break-before: avoid;
  break-before: avoid-page;
  page-break-inside: avoid;
  break-inside: avoid;
}
</style>

## 1. System Architecture
- Backend: Node.js + Express with JWT authentication; PostgreSQL via `pg` driver. SQL is written directly with a small transaction helper for atomic operations.
- Database: PostgreSQL 13. The schema, constraints, and sample data are created by `backend/init.sql` at container startup.
- Frontend: Angular SPA (Tailwind). Talks to the REST API, stores the signed-in user, and guards protected routes.
- Orchestration: `docker-compose.yml` launches `frontend`, `backend-node`, and `db`.
- Ports: frontend `:4200`, backend `:5001` (container `5000`), Postgres `:5433`.

Runtime flow
1) Registration/login issues an access token (Bearer) and sets a refresh cookie.
2) Authenticated pages include the token; backend checks role/status (passenger/airline/admin).
3) Database constraints and triggers enforce business rules (e.g., unique flight codes, valid seat bookings).

## 2. Data Model
Relational entities: cities and airports; airlines with fleet and configurations; routes and flights; passengers, tickets and booked seats; extras (baggage, services) attached at airport/airline/flight/ticket level with a clear pricing precedence.

Conceptual and logical models

<p class="keep-with-previous" align="center"><img src="SkyRouteConceptualModel.drawio.svg" alt="SkyRoute Conceptual Model" /></p>

Key constraints (from `backend/init.sql`)
- Uniqueness: `Airline.email`, `Airline.iataCode`, `Airline.icaoCode`, `Flight.flightCode`, `Seat(idAirplane,rowNumber,seatLetter)`; composite uniques on association tables.
- Checks: non‑negative prices; arrival time ≥ departure time.
- Foreign keys on all relations; indexes on common joins/filters.
- Trigger prevents double booking of the same seat on a flight.

Notes
- Seat classes are defined by rows in `AirplaneConfiguration`; `Seat` materializes real seats when configuring an airplane.
- Extra price precedence: Flight → Airline → Airport → 0.

## 3. REST Endpoints
Base URL: `http://localhost:5001`
Source: `backend-node/src/routes/*.ts` wired in `src/routes/index.ts`.

Authentication
This section covers registration, login, and token lifecycle: the frontend keeps the **access token** in memory and uses the **refresh cookie** to obtain a new token without asking credentials again.
- POST `/test` – health probe. Auth: none.
- POST `/register` – create passenger and return JWT + refresh cookie. Auth: none.
  **Request**
  ```json
  {
    "firstName": "Tommaso",
    "lastName": "D'Este",
    "email": "tommaso.deste.ve@gmail.com",
    "password": "Secret!23",
    "birthDate": "1990-12-30"
  }
  ```
  **Response 201**
  ```json
  {
    "message": "Registrazione completata con successo",
    "user": {
      "id": 5,
      "firstName": "Tommaso",
      "lastName": "D'Este",
      "email": "tommaso.deste.ve@gmail.com"
    },
    "access_token": "<JWT>"
  }
  ```
- POST `/login` – passenger or airline login. Auth: none.
  **Request**
  ```json
  {
    "email": "tommaso.deste.ve@gmail.com",
    "password": "Secret!23"
  }
  ```
  **Response 200**
  ```json
  {
    "message": "Login completato con successo",
    "user": {
      "id": 5,
      "firstName": "Tommaso",
      "lastName": "D'Este",
      "email": "tommaso.deste.ve@gmail.com",
      "type": "passenger",
      "isAdmin": false
    },
    "access_token": "<JWT>"
  }
  ```
- POST `/refresh` – exchange refresh cookie for a new access token. Auth: refresh cookie.
  **Response 200**
  ```json
  {
    "access_token": "<JWT>"
  }
  ```
- POST `/logout` – clear the refresh cookie. Auth: none.
- GET `/get/user` – current user profile (passenger/airline). Auth: JWT.
- GET `/verify-token` – token validity check. Auth: JWT.
- OPTIONS `/login`, `/refresh`, `/logout`, `/get/user`, `/verify-token` – CORS preflight.

Airlines
Endpoints for the airline lifecycle: self‑service signup, admin **approval/denial**, **first login** password change, and operational **statistics**.
- GET `/public/airlines` – list accepted airlines. Auth: none.
- GET `/airlines/pending` – list airline requests under review. Auth: none (admin UI).
- PUT `/airlines/:airlineId/approve` – approve a pending airline. Auth: admin policy (not enforced in code).
- PUT `/airlines/:airlineId/deny` – deny a pending airline. Auth: admin policy.
- POST `/admin/airlines` – admin creates airline with temporary password. Auth: admin policy.
  **Request**
  ```json
  {
    "name": "Global Air",
    "iataCode": "GA",
    "icaoCode": "GAL",
    "country": "USA",
    "email": "support@globalair.com",
    "password": "globalair"
  }
  ```
- PUT `/airline/first-login/change-password` – airline sets a new password; status becomes `accepted`. Auth: airline JWT (pending).
  **Request**
  ```json
  {
    "newPassword": "Stronger!456"
  }
  ```
- GET `/airline/statistics/flights` – KPIs: totals, tickets by flight/class, popular routes, monthly tickets. Auth: airline JWT (accepted).
- GET `/airline/statistics/revenue` – revenue by flight/class/extra and by month. Auth: airline JWT (accepted).
- POST `/register-airline` – self‑service airline signup (status `pending`). Auth: none.

Airplanes
Manage the airline **fleet**: create, update, and remove aircraft. The "with-config" endpoint runs a **transaction** that creates the airplane, **cabin configuration**, and **seats** together.
- GET `/airline/airplanes` – list fleet with optional configuration. Auth: airline JWT (accepted).
- POST `/airline/airplanes` – add airplane to fleet. Auth: airline JWT (accepted).
  **Request**
  ```json
  {
    "registration": "EI-DUA",
    "model": "Boeing 737-800"
  }
  ```
- POST `/airline/airplanes/with-config` – add airplane + configuration and generate seats atomically. Auth: airline JWT (accepted).
  **Request**
  ```json
  {
    "airplane": {
      "registration": "EI-DUA",
      "model": "Boeing 737-800"
    },
    "config": {
      "totalRows": 10,
      "seatsPerRow": 6,
      "firstClassRows": 1,
      "businessClassRows": 2,
      "economyClassRows": 7
    }
  }
  ```
  **Response 201**
  ```json
  {
    "message": "Airplane with configuration added successfully",
    "registration": "EI-DUA"
  }
  ```
- PUT `/airline/airplanes/:registration` – update airplane model. Auth: airline JWT (accepted).
- DELETE `/airline/airplanes/:registration` – delete airplane without scheduled flights. Auth: airline JWT (accepted).
- GET `/public/airplane/:registration/seats?flightId=...` – seat map, booked seats, and per‑class price if `flightId` provided. Auth: none.
  **Response 200 (excerpt)**
  ```json
  {
    "seats": [
      {
        "id": 101,
        "rowNumber": 1,
        "seatLetter": "A",
        "seatClass": "first",
        "price": 199.99,
        "isBooked": false
      }
    ],
    "organizedByRow": {
      "1": [
        {
          "id": 101,
          "seatLetter": "A"
        }
      ]
    },
    "configuration": {
      "totalRows": 10,
      "seatsPerRow": 6,
      "firstClassRows": 1,
      "businessClassRows": 2,
      "economyClassRows": 7
    }
  }
  ```

Airports
Admin catalog of **airports** with their **City** reference for creation and listing.
- GET `/airports` – list airports with their city. Auth: none.
- POST `/airports` – create airport linked to a city. Auth: admin workflow.
- GET `/cities/:cityId/airports` – airports for a given city. Auth: none.

Cities
Admin catalog of **cities** for search and insertion, used by route management and public autocomplete.
- GET `/public/cities?search=...` – search/list cities with a representative airport. Auth: none.
- GET `/cities?search=...` – admin-oriented listing. Auth: none.
- POST `/cities` – insert city (rejects duplicates). Auth: admin workflow.

Extras
Manage **extras** available at **airport**, **airline**, or **flight** level. Prices are resolved with a clear precedence (Flight → Airline → Airport → 0) to avoid ambiguity at checkout.
- GET `/airports/:airportId/extras` – extras configured for an airport. Auth: none.
- GET `/airline/manual-seat-selection-price` – get manual seat selection price. Auth: airline JWT (accepted).
- PUT `/airline/manual-seat-selection-price` – set/update manual seat selection price. Auth: airline JWT (accepted).
  **Request**
  ```json
  {
    "price": 12.00
  }
  ```
- GET `/airline/extras` – extras associated to the airline and remaining catalog. Auth: airline JWT (accepted).
- POST `/airline/extras` – create extra and associate to airline with price. Auth: airline JWT (accepted).
  **Request**
  ```json
  {
    "name": "Priority boarding",
    "price": 12.0,
    "description": "Board first",
    "type": "airline"
  }
  ```
- PUT `/airline/extras/:extraId` – update extra and/or price for the airline. Auth: airline JWT (accepted).
- DELETE `/airline/extras/:extraId` – remove airline extra if not used. Auth: airline JWT (accepted).
- GET `/airline/flights/:flightCode/extras` – list extras attached to a flight. Auth: airline JWT (accepted).
- POST `/airline/flights/:flightCode/extras` – attach extra to a flight. Auth: airline JWT (accepted).
  **Request**
  ```json
  {
    "idExtra": 5,
    "price": 8.00
  }
  ```
- DELETE `/airline/flights/:flightCode/extras/:extraId` – detach extra from a flight. Auth: airline JWT (accepted).
- POST `/airports/:airportId/extras` – add or link extra to airport with price. Auth: admin workflow.
- PUT `/airports/:airportId/extras/:extraId` – update airport extra price. Auth: admin workflow.
- DELETE `/airports/:airportId/extras/:extraId` – remove airport extra association. Auth: admin workflow.
- GET `/airport/extras` – airport extras with minimum configured price. Auth: none.
- GET `/public/flights/:flightCode/extras` – aggregate extras available for a flight with resolved price/source. Auth: none.
- POST `/airline/extras/associate/:extraId` – associate catalog extra to airline with price. Auth: airline JWT (accepted).
- DELETE `/airline/extras/dissociate/:extraId` – remove association if not purchased. Auth: airline JWT (accepted).

Flights
Publish and **search** for **flights**: public filters (cities, price range, airline) and authenticated management for the carrier’s own schedule.
- GET `/airline/flights` – list airline flights with route metadata. Auth: airline JWT (accepted).
- GET `/airline/routes/:routeId/previous-flight-code` – suggest next code for a route. Auth: airline JWT (accepted).
- PUT `/airline/flights/:flightCode` – update timings, aircraft, route, and prices. Auth: airline JWT (accepted).
- GET `/public/flights` – search flights. Filters: `departureCity, arrivalCity, minPrice, maxPrice, airlineCode`. Auth: none.
  **Response 200 (one item)**
  ```json
  {
    "id": 1,
    "flightCode": "AI123",
    "departureCity": "Roma",
    "arrivalCity": "Milano",
    "departureRealTime": "2023-12-15T08:00:00.000+01:00",
    "arrivalRealTime": "2023-12-15T09:15:00.000+01:00",
    "economyPrice": 99.99,
    "firstClassPrice": 299.99,
    "businessPrice": 199.99,
    "airline": {
      "name": "Air Italia",
      "iataCode": "AI"
    },
    "departureAirportId": 1,
    "arrivalAirportId": 2
  }
  ```
- POST `/airline/flights` – create flight on an associated route with fleet airplane. Auth: airline JWT (accepted).
  **Request**
  ```json
  {
    "flightCode": "AI124",
    "departureRealTime": "2023-12-15T08:00:00.000Z",
    "arrivalRealTime": "2023-12-15T09:15:00.000Z",
    "idRoute": 1,
    "idAirplane": "EI-DUA",
    "economyPrice": 99.99,
    "businessPrice": 199.99,
    "firstClassPrice": 299.99
  }
  ```
- DELETE `/airline/flights/:flightCode` – delete flight without tickets. Auth: airline JWT (accepted).
- GET `/public/flights/id/:flightId` – flight details by id. Auth: none.
- GET `/public/flights/:flightCode` – flight details by code. Auth: none.
- GET `/public/flights/:flightCode/airplane` – airplane configuration for the flight. Auth: none.

Airline ↔ Routes
Associazione tra **compagnia** e **rotta**: permette a una airline di operare su una tratta (ed è prerequisito per creare i voli).
- GET `/airline/routes` – routes associated to the airline. Auth: airline JWT (accepted).
- POST `/airline/routes` – associate route (or create+associate). Auth: airline JWT (accepted).
- DELETE `/airline/routes/:airlineRouteId` – remove association if unused by flights. Auth: airline JWT (accepted).

Tickets
Purchase **tickets**: assign seats (manual or automatic), compute base price by **ticketClass**, and add **seatSelectionPrice** and **extras** following the price precedence.
- POST `/tickets/purchase` – purchase tickets for a flight; handles seat auto/manual assignment and extras. Auth: passenger JWT.
  **Request (single passenger)**
  ```json
  {
    "flightId": 1,
    "passengers": [{
      "firstName": "Tommaso",
      "lastName": "D'Este",
      "ticketClass":"Business",
      "assignedSeatId": 2,
      "isSeatManuallySelected": true,
      "seatSelectionPrice": 9.99,
      "selectedExtras": {
        "4": true,
        "6": true
      }
    }],
    "paymentDetails": {
      "cardNumber": "4242424242424242",
      "cardHolderName": "ADA L.",
      "totalAmount": 199.99
    }
  }
  ```
  **Response 201 (excerpt)**
  ```json
  {
    "message": "Biglietti acquistati con successo",
    "tickets": [
      {
        "id": 101,
        "flightId": 12,
        "seatId": 345,
        "ticketClass": "Business"
      }
    ],
    "totalAmount": 199.99,
    "paymentStatus": "completed"
  }
  ```
- POST `/tickets/purchase-stopover` – purchase for two flights in one call (supports nested `stopoverData`). Auth: passenger JWT.
- GET `/tickets/passenger/:passengerId` – tickets for a passenger (self access). Auth: passenger JWT.
- GET `/get/tickets` – tickets for current user with flight, seat, and extras. Auth: passenger JWT.

Admin
Administrative maintenance: safe checks and deletions (within a transaction) for sensitive entities.
- DELETE `/admin/users/:email` – delete passenger and dependents in one transaction. Auth: admin JWT.
- GET `/admin/users/:email/exists` – verify passenger existence. Auth: admin JWT.

## 4. Authentication and Security
The backend uses **JWT** for request authentication and separates the **access token** (24h) from the **refresh cookie** (30 days). Passwords are hashed with **bcryptjs**. **CORS** is restricted to development origins; **cookies** are only used for refresh while APIs use **Bearer**. **Roles** (passenger, airline, admin) enforce access; airline management actions require `requestStatus = accepted`.

## 5. Angular Front End
- Components: `home`, `login`, `register`, `flights`, `seats`, `seats-selection`, `luggages`, `payment`, `user-page`, `airline-dashboard` (airplanes, routes, flights, extras, stats), `stopover-booking`, `first-login-password-change`, plus `components/city-autocomplete`.
- Services: `auth.service` (session, tokens, tickets), `airline.service` (airline CRUD, routes, flights, extras, airports/cities), `admin.service`.
- Routing and guards in `src/app/app.routes.ts` (`AdminGuard`, `NonAdminGuard`).
- UI: Tailwind CSS, reactive forms, debounced autocomplete.

## 6. Example Workflows
Passenger purchase (single flight)
1) Search anonymously: `GET /public/cities`, then `GET /public/flights?...`.
2) Login: `POST /login` → `access_token` + refresh cookie.
3) Seat map: `GET /public/airplane/{registration}/seats?flightId=...`.
4) Purchase: `POST /tickets/purchase` with passengers, class, seat, extras.

Stopover purchase
- Use `POST /tickets/purchase-stopover` with two flight IDs and per‑flight choices.

Airline management
- Create airplane with config: `POST /airline/airplanes/with-config`.
- Associate a route: `POST /airline/routes` (existing `idRoute` or `{ departureCityId, arrivalCityId }`).
- Create flight: `POST /airline/flights` (use previous code suggestion).
- Extras: `PUT /airline/manual-seat-selection-price`; per‑flight extras `POST /airline/flights/:flightCode/extras`.

Admin maintenance
- Delete user and dependencies: `DELETE /admin/users/:email`.

## 6. Application Workflow 

### Example Walkthroughs

 - Airline management workflow

    Whenever the user logs in as an airline manager he will be presented with the airline dashboard and the following workflow :

    #### Statistics
    <p align="center" class="keep-with-previous"><img src="Screenshots/Statistics.png" alt="Airline statistics dashboard" width="720" /></p>

    #### Aircraft managment
    <p align="center" class="keep-with-previous"><img src="Screenshots/Management.png" alt="Airline management hub" width="720" /></p>
    <p align="center" class="keep-with-previous"><img src="Screenshots/Management2.png" alt="Airline management secondary view" width="720" /></p>

    #### Routes
    <p align="center" class="keep-with-previous"><img src="Screenshots/Routes.png" alt="Routes configuration screen" width="720" /></p>

    #### Flights
    <p align="center" class="keep-with-previous"><img src="Screenshots/Flights.png" alt="Flights publishing screen" width="720" /></p>

    #### Extras
    <p align="center" class="keep-with-previous"><img src="Screenshots/Extras.png" alt="Extras catalog management" width="720" /></p>

- User workflow

    Whenever a guest/user opens the website they start on the public landing page. The only functionality available in this page is searching flights

    #### HomePage
    <p align="center" class="keep-with-previous"><img src="Screenshots/Home.png" alt="Home landing page" width="720" /></p>

    #### Flights searching page
    <p align="center" class="keep-with-previous"><img src="Screenshots/Search.png" alt="Flight search with filters" width="720" /></p>

    #### Seats Selection (either manually or casually)
    <p align="center" class="keep-with-previous"><img src="Screenshots/Seats.png" alt="Seat selection step" width="720" /></p>

    #### Choose extras
    <p align="center" class="keep-with-previous"><img src="Screenshots/Choose.png" alt="Extras selection modal" width="720" /></p>

    #### Payment
    <p align="center" class="keep-with-previous"><img src="Screenshots/Payment.png" alt="Payment confirmation screen" width="720" /></p>

    #### Resume
    <p align="center" class="keep-with-previous"><img src="Screenshots/Resume.png" alt="Ticket resume page" width="720" /></p>

- Admin workflow

    The admin user will be able to manage the users and the airline. The admin panel have to possibility to add airlines, see airports extras, see all the cities in the database, add airports and manage their extras and delete users.

    <p align="center" class="keep-with-previous"><img src="Screenshots/Admin1.png" alt="Admin management panel" width="720" /></p>

    #### Airline management

    When the admin registers a new airline has the possibility to add all the features and a temporary password of the airline, and whenever the airline will receive their credentials after the first login will have to create a personal and confidential password.
    <p align="center" class="keep-with-previous"><img src="Screenshots/Admin2.png" alt="Admin user maintenance panel" width="720" /></p>
