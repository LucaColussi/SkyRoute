# SkyRoute

##  System Architecture
- **Backend (Node.js + Express)** — inside `backend-node/` there are small JavaScript modules, each responsible for a group of routes. Utility functions attach the JWT token to requests and send queries to PostgreSQL through the `pg` driver.
- **Database (PostgreSQL 13)** — when the project starts, `backend/init.sql` creates the tables, configures the safeguards, and loads sample data so everyone can navigate the same dataset.
- **Frontend (Angular and Tailwind)** — the client side is written in Angular: it talks to the backend, stores the signed-in user in the browser, and at every navigation step checks whether that user is allowed to open a given page.
- **Container orchestration** — `docker-compose.yml` launches `frontend`, `backend-node`, and `db`. Once they are up, you can open the web interface on port 4200, call the API on 5001, and connect to PostgreSQL on 5433.


**Runtime flow in simple words**
1. When someone logs in or registers, the backend answers with a token plus a refresh cookie, and the browser takes care of storing them for the next calls.
2. Pages that require authentication (airline dashboard, checkout, admin) include that token in every request; the backend checks it and rejects users who do not match the required role.
3. PostgreSQL keeps the data coherent with its constraints and triggers, so even an external client would have to respect the same business rules.


##  Data Model
The system uses a PostreSQL relational database with the following key entities and relationships :

<img src="Screenshots/SkyRouteConceptualModel.drawio.svg" alt="SkyRoute Conceptual Model" style="max-height: 330px;" />

### Key relationships 
- `City` -> `Airport`: every airport references an existing city (`Airport.idCity`), so routes always depart from and arrive in a valid location.
- `Airline` owns its fleet and layouts (`AirplaneConfiguration.idAirplane`, `Seat.idAirplane`), ensuring aircraft, configurations, and seats remain scoped to the carrier.
- `Route` links departure and arrival cities (two FKs to `City`) and is published to airlines via the bridge table `AirlineRoute`, which keeps the airline-route pair unique.
- `Flight` ties a route to a concrete aircraft (`Flight.idRoute`, `Flight.idAirplane`) and stores fare classes; `FlightExtra` extends the services available on specific departures.
- `Passenger` creates bookings (`Booking`) and tickets (`Ticket`): tickets keep a reference to the chosen flight (`idFlight`) and optionally to the parent booking (`idBooking`).
- `Ticket` -> `Seat`: `BookedSeat` binds a seat to a ticket and, through triggers, guarantees the seat belongs to the aircraft of that flight and cannot be double-booked.
- Extras management: `AirlineExtra`, `AirportExtra`, `FlightExtra`, and `TicketExtra` bridge airlines, airports, flights, and tickets with the shared `Extra` catalog to keep ancillary services consistent.

##  REST Endpoints

### Authentication (`authRouter`)
- `POST /test` – health probe to verify the service is alive. 

- `POST /register` – create a passenger account and return JWT + refresh cookie. Auth: none.

  **Request**
  ```json
  {
    "firstName": "Luca",
    "lastName": "Colussi",
    "email": "luca.colussi@example.com",
    "password": "StrongPass!23",
    "birthDate": "1999-08-17"
  }
  ```
  **Response 201**
  ```json
  {
    "message": "Registrazione completata con successo",
    "user": {
      "id": 312,
      "firstName": "Luca",
      "lastName": "Colussi",
      "email": "luca.colussi@example.com"
    },
    "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
  }
  ```

- `POST /login` – authenticate passenger or airline credentials and issue tokens. Auth: none.

  **Request**
  ```json
  {
    "email": "luca.colussi@example.com",
    "password": "StrongPass!23"
  }
  ```
  **Response 200 (passenger)**
  ```json
  {
    "message": "Login completato con successo",
    "user": {
      "id": 312,
      "firstName": "Luca",
      "lastName": "Colussi",
      "email": "luca.colussi@example.com",
      "type": "passenger",
      "isAdmin": false
    },
    "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
  }
  ```
  **Response 200 (airline)**
  ```json
  {
    "message": "Login completato con successo",
    "user": {
      "id": 21,
      "name": "SkyRoute Airlines",
      "iataCode": "SR",
      "icaoCode": "SKRT",
      "email": "ops@skyroute.it",
      "type": "airline",
      "isFirstLogin": false,
      "requestStatus": "accepted"
    },
    "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
  }
  ```

- `POST /refresh` – exchange the HttpOnly refresh cookie for a fresh access token. Auth: refresh cookie.

  **Response 200**
  ```json
  {
    "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
  }
  ```

- `POST /logout` – clear the refresh cookie and invalidate the browser session. Auth: none.

  **Response 200**
  ```json
  {
    "message": "Logout effettuato"
  }
  ```

- `GET /get/user` – retrieve the current user profile (passenger or airline). Auth: passenger or airline JWT.

  **Response 200 (passenger)**
  ```json
  {
    "id": 312,
    "firstName": "Luca",
    "lastName": "Colussi",
    "email": "luca.colussi@example.com",
    "type": "passenger",
    "isAdmin": false
  }
  ```
  **Response 200 (airline)**
  ```json
  {
    "id": 21,
    "name": "SkyRoute Airlines",
    "iataCode": "SR",
    "icaoCode": "SKRT",
    "country": "Italy",
    "email": "ops@skyroute.it",
    "type": "airline",
    "isFirstLogin": false,
    "requestStatus": "accepted"
  }
  ```

- `GET /verify-token` – simple token validity check used by the frontend guard. Auth: passenger or airline JWT.

  **Response 200**
  ```json
  {
    "valid": true,
    "user": "luca.colussi@example.com"
  }
  ```

- `OPTIONS /login`, `/refresh`, `/logout`, `/get/user`, `/verify-token` – CORS preflight support for the matching endpoints. Auth: none.

  **Response 200**
  ```json
  {
    "message": "preflight accepted"
  }
  ```

### Airlines (`airlineRouter`)
- `GET /public/airlines` – list accepted airlines for search/autocomplete. Auth: none.

  **Response 200**
  ```json
  [
    {
      "id": 21,
      "name": "SkyRoute Airlines",
      "iataCode": "SR",
      "country": "Italy"
    },
    {
      "id": 42,
      "name": "NorthWind",
      "iataCode": "NW",
      "country": "Norway"
    }
  ]
  ```

- `GET /airlines/pending` – fetch airline registration requests awaiting review. Auth: none (admin UI consumes it).

  **Response 200**
  ```json
  [
    {
      "id": 34,
      "name": "EuroJet",
      "iataCode": "EJ",
      "icaoCode": "EJT1",
      "country": "Germany",
      "email": "ceo@eurojet.eu",
      "requestStatus": "pending"
    }
  ]
  ```

- `PUT /airlines/:airlineId/approve` – mark a pending airline as accepted. Auth: none in code (expected to be admin-only).

  **Response 200**
  ```json
  {
    "message": "Compagnia aerea approvata con successo",
    "airline": {
      "id": 34,
      "name": "EuroJet",
      "requestStatus": "accepted"
    }
  }
  ```

- `PUT /airlines/:airlineId/deny` – reject a pending airline and block access. Auth: none in code (expected to be admin-only).

  **Response 200**
  ```json
  {
    "message": "Compagnia aerea rifiutata con successo",
    "airline": {
      "id": 34,
      "name": "EuroJet",
      "requestStatus": "denied"
    }
  }
  ```

- `POST /admin/airlines` – create an airline on behalf of staff with a temporary password. Auth: none in code (admin workflow).

  **Request**
  ```json
  {
    "name": "SkyRoute Airlines",
    "iataCode": "SR",
    "icaoCode": "SKRT",
    "country": "Italy",
    "email": "ops@skyroute.it",
    "password": "TempPass!23"
  }
  ```
  **Response 201**
  ```json
  {
    "message": "Compagnia aerea aggiunta con successo dall'admin",
    "airline": {
      "id": 21,
      "name": "SkyRoute Airlines",
      "iataCode": "SR",
      "icaoCode": "SKRT",
      "country": "Italy",
      "email": "ops@skyroute.it",
      "requestStatus": "pending"
    }
  }
  ```

- `PUT /airline/first-login/change-password` – let a pending airline set a new password on first login. Auth: airline JWT (pending status required).

  **Request**
  ```json
  {
    "newPassword": "MySecure#Pass2024"
  }
  ```
  **Response 200**
  ```json
  {
    "message": "Password aggiornata con successo. Primo accesso completato."
  }
  ```

- `GET /airline/statistics/flights` – aggregated flight/ticket KPIs for the logged-in airline. Auth: airline JWT + accepted status.

  **Response 200**
  ```json
  {
    "totalFlights": 28,
    "completedFlights": 19,
    "upcomingFlights": 9,
    "ticketsByFlight": {
      "SR101": 132,
      "SR207": 98
    },
    "popularRoutes": [
      {
        "route": "Rome - Paris",
        "count": 180,
        "flights": 4
      }
    ],
    "ticketsByClass": {
      "economy": 260,
      "business": 55,
      "firstClass": 12,
      "total": 327
    },
    "monthlyTickets": [
      {
        "month": "2024-03",
        "tickets": 102
      },
      {
        "month": "2024-04",
        "tickets": 140
      }
    ]
  }
  ```

- `GET /airline/statistics/revenue` – revenue report broken down by flight, class, extras, and month. Auth: airline JWT + accepted status.

  **Response 200**
  ```json
  {
    "totals": {
      "gross": 147560.5,
      "tickets": 129320.5,
      "extras": 18240.0
    },
    "byFlight": [
      {
        "flightCode": "SR101",
        "revenue": 28570.0,
        "extras": 3120.0
      }
    ],
    "byClass": {
      "economy": 75640.0,
      "business": 39580.5,
      "firstClass": 14100.0
    },
    "monthly": [
      {
        "month": "2024-03",
        "grossRevenue": 48210.0
      },
      {
        "month": "2024-04",
        "grossRevenue": 53430.5
      }
    ]
  }
  ```

- `POST /register-airline` – submit a self-service airline signup request (enters `pending`). Auth: none.

  **Request**
  ```json
  {
    "name": "EuroJet",
    "iataCode": "EJ",
    "icaoCode": "EJT1",
    "country": "Germany",
    "email": "info@eurojet.eu",
    "password": "TempPass#2024"
  }
  ```
  **Response 201**
  ```json
  {
    "message": "Richiesta di registrazione inviata con successo",
    "status": "pending"
  }
  ```

### Airplanes (`airplaneRouter`)
- `GET /airline/airplanes` – list the carrier fleet with optional configuration info. Auth: airline JWT + accepted status.

  **Response 200**
  ```json
  [
    {
      "registration": "SR-A320",
      "model": "Airbus A320",
      "configuration": {
        "totalRows": 30,
        "seatsPerRow": 6,
        "totalSeats": 180,
        "firstClassRows": 4,
        "businessClassRows": 8,
        "economyClassRows": 18
      }
    },
    {
      "registration": "SR-E195",
      "model": "Embraer 195",
      "configuration": null
    }
  ]
  ```

- `POST /airline/airplanes` – add a bare airplane to the fleet. Auth: airline JWT + accepted status.

  **Request**
  ```json
  {
    "registration": "SR-E195",
    "model": "Embraer 195"
  }
  ```
  **Response 201**
  ```json
  {
    "message": "Aereo aggiunto con successo",
    "airplane": {
      "registration": "SR-E195",
      "model": "Embraer 195"
    }
  }
  ```

- `POST /airline/airplanes/with-config` – add an airplane and generate cabin configuration and seats transactionally. Auth: airline JWT + accepted status.

  **Request**
  ```json
  {
    "airplane": {
      "registration": "SR-A321",
      "model": "Airbus A321neo"
    },
    "config": {
      "totalRows": 32,
      "seatsPerRow": 6,
      "firstClassRows": 4,
      "businessClassRows": 8,
      "economyClassRows": 20
    }
  }
  ```
  **Response 201**
  ```json
  {
    "message": "Airplane with configuration added successfully",
    "registration": "SR-A321"
  }
  ```

- `PUT /airline/airplanes/:registration` – update the airplane model. Auth: airline JWT + accepted status.

  **Request**
  ```json
  {
    "model": "Airbus A321neo LR"
  }
  ```
  **Response 200**
  ```json
  {
    "message": "Aereo aggiornato con successo",
    "airplane": {
      "registration": "SR-A321",
      "model": "Airbus A321neo LR"
    }
  }
  ```

- `DELETE /airline/airplanes/:registration` – remove an airplane that has no scheduled flights. Auth: airline JWT + accepted status.

  **Response 200**
  ```json
  {
    "message": "Aereo eliminato con successo"
  }
  ```

- `GET /public/airplane/:registration/seats` – expose seat map (and prices/booked seats when `flightId` is provided). Auth: none.

  **Response 200**
  ```json
  {
    "seats": [
      {
        "id": 101,
        "rowNumber": 1,
        "seatLetter": "A",
        "seatClass": "first",
        "price": 420.0,
        "isBooked": false
      }
    ],
    "organizedByRow": {
      "1": [
        {
          "id": 101,
          "rowNumber": 1,
          "seatLetter": "A",
          "seatClass": "first",
          "price": 420.0,
          "isBooked": false
        }
      ]
    },
    "configuration": {
      "totalRows": 30,
      "seatsPerRow": 6,
      "firstClassRows": 4,
      "businessClassRows": 8,
      "economyClassRows": 18
    }
  }
  ```

### Airports (`airportsRouter`)
- `GET /airports` – list airports with their city reference. Auth: none.

  **Response 200**
  ```json
  [
    {
      "id": 1,
      "name": "Aeroporto di Roma Fiumicino",
      "idCity": 10,
      "cityName": "Rome"
    },
    {
      "id": 2,
      "name": "Paris Charles de Gaulle",
      "idCity": 11,
      "cityName": "Paris"
    }
  ]
  ```

- `POST /airports` – create a new airport bound to an existing city. Auth: none (admin workflow).

  **Request**
  ```json
  {
    "name": "Berlin Brandenburg",
    "idCity": 14
  }
  ```
  **Response 201**
  ```json
  {
    "id": 9,
    "name": "Berlin Brandenburg",
    "idCity": 14,
    "cityName": "Berlin"
  }
  ```

- `GET /cities/:cityId/airports` – list airports for a specific city. Auth: none.

  **Response 200**
  ```json
  [
    {
      "id": 1,
      "name": "Aeroporto di Roma Fiumicino",
      "idCity": 10,
      "cityName": "Rome"
    }
  ]
  ```

### Cities (`cityRouter`)
- `GET /public/cities` – search or list cities with a representative airport. Auth: none.

  **Response 200**
  ```json
  [
    {
      "id": 10,
      "name": "Rome",
      "airportName": "Aeroporto di Roma Fiumicino"
    },
    {
      "id": 11,
      "name": "Paris",
      "airportName": "Paris Charles de Gaulle"
    }
  ]
  ```

- `GET /cities` – admin-oriented listing with optional search. Auth: none.

  **Response 200**
  ```json
  [
    {
      "id": 10,
      "name": "Rome",
      "airportName": "Aeroporto di Roma Fiumicino"
    }
  ]
  ```

- `POST /cities` – insert a new city (duplicate names are rejected). Auth: none.

  **Request**
  ```json
  {
    "name": "Lisbon"
  }
  ```
  **Response 201**
  ```json
  {
    "id": 27,
    "name": "Lisbon"
  }
  ```

### Extras (`extraRouter`)
- `GET /airports/:airportId/extras` – list extras configured for a given airport. Auth: none.

  **Response 200**
  ```json
  [
    {
      "id": 5,
      "name": "Fast Track Security",
      "description": "Corsia prioritaria ai controlli",
      "type": "airport",
      "price": 18.5
    }
  ]
  ```

- `GET /airline/manual-seat-selection-price` – fetch the manual seat selection price for the logged-in airline. Auth: airline JWT + accepted status.

  **Response 200**
  ```json
  {
    "configured": true,
    "price": 12.0
  }
  ```

- `PUT /airline/manual-seat-selection-price` – set or update the airline’s manual seat selection price. Auth: airline JWT + accepted status.

  **Request**
  ```json
  {
    "price": 14.5
  }
  ```
  **Response 200**
  ```json
  {
    "message": "Prezzo selezione posto manuale aggiornato",
    "price": 14.5
  }
  ```

- `GET /airline/extras` – show extras already associated with the airline and the remaining catalog. Auth: airline JWT + accepted status.

  **Response 200**
  ```json
  {
    "associatedExtras": [
      {
        "id": 8,
        "name": "Bagaglio extra 20kg",
        "description": "Aggiungi un collo da stiva",
        "type": "airline",
        "price": 35.0
      }
    ],
    "availableExtras": [
      {
        "id": 12,
        "name": "Wi-Fi a bordo",
        "description": "Connessione per tutta la durata del volo",
        "type": "airline"
      }
    ]
  }
  ```

- `POST /airline/extras` – create a new extra and associate it to the airline. Auth: airline JWT + accepted status.

  **Request**
  ```json
  {
    "name": "Priority Boarding",
    "price": 9.9,
    "description": "Imbarco prioritario"
  }
  ```
  **Response 201**
  ```json
  {
    "message": "Extra aggiunto con successo",
    "extra": {
      "id": 15,
      "name": "Priority Boarding",
      "description": "Imbarco prioritario",
      "type": "airline",
      "price": 9.9
    }
  }
  ```

- `PUT /airline/extras/:extraId` – update the price/details of an airline extra. Auth: airline JWT + accepted status.

  **Request**
  ```json
  {
    "price": 39.0,
    "description": "Collo extra fino a 20kg"
  }
  ```
  **Response 200**
  ```json
  {
    "message": "Extra aggiornato con successo",
    "extra": {
      "id": 8,
      "name": "Bagaglio extra 20kg",
      "description": "Collo extra fino a 20kg",
      "type": "airline",
      "price": 39.0
    }
  }
  ```

- `DELETE /airline/extras/:extraId` – remove an airline extra association (only if not in use). Auth: airline JWT + accepted status.

  **Response 200**
  ```json
  {
    "message": "Extra eliminato con successo"
  }
  ```

- `GET /airline/flights/:flightCode/extras` – list extras already attached to a specific flight. Auth: airline JWT + accepted status.

  **Response 200**
  ```json
  {
    "flightExtras": [
      {
        "id": 18,
        "name": "Champagne di benvenuto",
        "description": "Servito ai passeggeri business",
        "price": null
      }
    ],
    "availableExtras": [
      {
        "id": 20,
        "name": "Menù gourmet",
        "description": "Pasto premium a bordo",
        "price": null
      }
    ]
  }
  ```

- `POST /airline/flights/:flightCode/extras` – attach an extra to a flight owned by the airline. Auth: airline JWT + accepted status.

  **Request**
  ```json
  {
    "idExtra": 20,
    "price": 25.0
  }
  ```
  **Response 201**
  ```json
  {
    "message": "Extra aggiunto al volo",
    "flightExtra": {
      "flightCode": "SR207",
      "extraId": 20,
      "price": 25.0
    }
  }
  ```

- `DELETE /airline/flights/:flightCode/extras/:extraId` – detach an extra from a flight. Auth: airline JWT + accepted status.

  **Response 200**
  ```json
  {
    "message": "Extra rimosso dal volo"
  }
  ```

- `POST /airports/:airportId/extras` – add or link an extra to an airport with a price. Auth: none (admin workflow).

  **Request**
  ```json
  {
    "idExtra": 5,
    "price": 15.0
  }
  ```
  **Response 201**
  ```json
  {
    "message": "Extra associato all'aeroporto",
    "airportExtra": {
      "airportId": 2,
      "extraId": 5,
      "price": 15.0
    }
  }
  ```

- `PUT /airports/:airportId/extras/:extraId` – update the airport-specific price. Auth: none (admin workflow).

  **Request**
  ```json
  {
    "price": 19.5
  }
  ```
  **Response 200**
  ```json
  {
    "message": "Prezzo aggiornato",
    "airportExtra": {
      "airportId": 2,
      "extraId": 5,
      "price": 19.5
    }
  }
  ```

- `DELETE /airports/:airportId/extras/:extraId` – remove an airport-extra association. Auth: none (admin workflow).

  **Response 200**
  ```json
  {
    "message": "Extra rimosso dall'aeroporto"
  }
  ```

- `GET /airport/extras` – list airport extras with the minimum configured price. Auth: none.

  **Response 200**
  ```json
  [
    {
      "extraId": 5,
      "name": "Fast Track Security",
      "minPrice": 15.0
    }
  ]
  ```

- `GET /public/flights/:flightCode/extras` – aggregate extras available for a flight (flight, airline, airport sources). Auth: none.

  **Response 200**
  ```json
  {
    "flightExtras": [
      {
        "id": 18,
        "name": "Champagne di benvenuto",
        "price": 0
      }
    ],
    "airlineExtras": [
      {
        "id": 8,
        "name": "Bagaglio extra 20kg",
        "price": 39.0
      }
    ],
    "airportExtras": [
      {
        "id": 5,
        "name": "Fast Track Security",
        "price": 19.5
      }
    ]
  }
  ```

- `POST /airline/extras/associate/:extraId` – attach an existing catalog extra to the airline with a price. Auth: airline JWT + accepted status.

  **Request**
  ```json
  {
    "price": 8.5
  }
  ```
  **Response 201**
  ```json
  {
    "message": "Extra associato alla compagnia",
    "extra": {
      "id": 12,
      "price": 8.5
    }
  }
  ```

- `DELETE /airline/extras/dissociate/:extraId` – remove an extra from the airline if it has no purchased instances. Auth: airline JWT + accepted status.

  **Response 200**
  ```json
  {
    "message": "Extra dissociato dalla compagnia"
  }
  ```

### Flights (`flightRouter`)
- `GET /airline/flights` – list flights operated by the logged-in airline with route metadata. Auth: airline JWT + accepted status.

  **Response 200**
  ```json
  [
    {
      "id": 77,
      "flightCode": "SR207",
      "departureTime": "2024-05-12T08:45:00Z",
      "arrivalTime": "2024-05-12T11:05:00Z",
      "route": {
        "departureCity": "Rome",
        "arrivalCity": "Paris"
      },
      "airplane": {
        "registration": "SR-A320",
        "model": "Airbus A320"
      },
      "economyPrice": 89.99,
      "businessPrice": 219.99,
      "firstClassPrice": 389.99
    }
  ]
  ```

- `GET /airline/routes/:routeId/previous-flight-code` – suggest the next flight code for a route. Auth: airline JWT + accepted status.

  **Response 200**
  ```json
  {
    "previous": "SR206",
    "suggested": "SR207"
  }
  ```

- `PUT /airline/flights/:flightCode` – update timings, aircraft, route, or pricing for a flight. Auth: airline JWT + accepted status.

  **Request**
  ```json
  {
    "departureTime": "2024-05-12T09:15:00Z",
    "arrivalTime": "2024-05-12T11:35:00Z",
    "economyPrice": 94.99
  }
  ```
  **Response 200**
  ```json
  {
    "message": "Volo aggiornato con successo",
    "flight": {
      "flightCode": "SR207",
      "departureTime": "2024-05-12T09:15:00Z",
      "arrivalTime": "2024-05-12T11:35:00Z",
      "economyPrice": 94.99
    }
  }
  ```

- `GET /public/flights` – search flights with filters (cities, price range, airline code). Auth: none.

  **Response 200**
  ```json
  {
    "items": [
      {
        "id": 77,
        "flightCode": "SR207",
        "airline": "SkyRoute Airlines",
        "departureCity": "Rome",
        "arrivalCity": "Paris",
        "departureTime": "2024-05-12T08:45:00Z",
        "arrivalTime": "2024-05-12T11:05:00Z",
        "economyPrice": 89.99
      }
    ],
    "total": 1
  }
  ```

- `POST /airline/flights` – create a new flight on a registered route using a fleet aircraft. Auth: airline JWT + accepted status.

  **Request**
  ```json
  {
    "flightCode": "SR208",
    "idRoute": 12,
    "idAirplane": "SR-A320",
    "departureTime": "2024-05-15T06:30:00Z",
    "arrivalTime": "2024-05-15T08:55:00Z",
    "economyPrice": 79.99,
    "businessPrice": 199.99,
    "firstClassPrice": 349.99
  }
  ```
  **Response 201**
  ```json
  {
    "message": "Volo creato con successo",
    "flight": {
      "flightCode": "SR208",
      "idRoute": 12,
      "idAirplane": "SR-A320"
    }
  }
  ```

- `DELETE /airline/flights/:flightCode` – delete a flight with no issued tickets. Auth: airline JWT + accepted status.

  **Response 200**
  ```json
  {
    "message": "Volo eliminato con successo"
  }
  ```

- `GET /public/flights/id/:flightId` – retrieve flight details by identifier. Auth: none.

  **Response 200**
  ```json
  {
    "id": 77,
    "flightCode": "SR207",
    "airline": "SkyRoute Airlines",
    "departureCity": "Rome",
    "arrivalCity": "Paris",
    "departureTime": "2024-05-12T08:45:00Z",
    "arrivalTime": "2024-05-12T11:05:00Z",
    "economyPrice": 89.99,
    "businessPrice": 219.99,
    "firstClassPrice": 389.99
  }
  ```

- `GET /public/flights/:flightCode` – retrieve flight details by code. Auth: none.

  **Response 200**
  ```json
  {
    "id": 77,
    "flightCode": "SR207",
    "airline": "SkyRoute Airlines",
    "route": {
      "departureCity": "Rome",
      "arrivalCity": "Paris"
    },
    "departureTime": "2024-05-12T08:45:00Z",
    "arrivalTime": "2024-05-12T11:05:00Z",
    "prices": {
      "economy": 89.99,
      "business": 219.99,
      "firstClass": 389.99
    }
  }
  ```

- `GET /public/flights/:flightCode/airplane` – expose the airplane configuration linked to the flight. Auth: none.

  **Response 200**
  ```json
  {
    "registration": "SR-A320",
    "model": "Airbus A320",
    "configuration": {
      "totalRows": 30,
      "seatsPerRow": 6,
      "firstClassRows": 4,
      "businessClassRows": 8,
      "economyClassRows": 18
    }
  }
  ```

### Routes (`airlineRoutesRouter`)
- `GET /airline/routes` – list the routes associated with the airline. Auth: airline JWT + accepted status.

  **Response 200**
  ```json
  [
    {
      "id": 12,
      "departureCity": "Rome",
      "arrivalCity": "Paris",
      "iataCode": "SR"
    }
  ]
  ```

- `POST /airline/routes` – associate (or create and then associate) a route to the airline. Auth: airline JWT + accepted status.

  **Request**
  ```json
  {
    "departureCityId": 10,
    "arrivalCityId": 11
  }
  ```
  **Response 201**
  ```json
  {
    "message": "Rotta associata con successo",
    "airlineRoute": {
      "id": 38,
      "idRoute": 12,
      "idAirline": 21
    }
  }
  ```

- `DELETE /airline/routes/:airlineRouteId` – remove a route association when no flights use it. Auth: airline JWT + accepted status.

  **Response 200**
  ```json
  {
    "message": "Rotta rimossa dalla compagnia"
  }
  ```

### Tickets (`ticketRouter`)
- `POST /tickets/purchase` – purchase tickets for one flight, handling seat assignment and extras. Auth: passenger JWT.

  **Request**
  ```json
  {
    "flightId": 77,
    "passengers": [
      {
        "firstName": "Luca",
        "lastName": "Colussi",
        "ticketClass": "Economy",
        "assignedSeatId": 401,
        "isSeatManuallySelected": true,
        "selectedExtras": {
          "8": true
        }
      }
    ],
    "paymentDetails": {
      "cardHolderName": "Luca Colussi",
      "cardNumber": "4242424242424242",
      "totalAmount": 139.99
    }
  }
  ```
  **Response 201**
  ```json
  {
    "message": "Biglietti acquistati con successo",
    "tickets": [
      {
        "id": 556,
        "ticketClass": "Economy",
        "seatId": 401
      }
    ],
    "paymentStatus": "completed",
    "transactionId": "TXN_1711362120000_77"
  }
  ```

- `POST /tickets/purchase-stopover` – purchase a stopover itinerary covering two flights in one transaction. Auth: passenger JWT.

  **Request**
  ```json
  {
    "stopoverData": {
      "firstFlightId": 77,
      "secondFlightId": 88
    },
    "passengers": [
      {
        "firstName": "Luca",
        "lastName": "Colussi",
        "firstFlight": {
          "ticketClass": "Economy",
          "selectedExtras": ["8"]
        },
        "secondFlight": {
          "ticketClass": "Economy",
          "selectedExtras": []
        }
      }
    ],
    "paymentDetails": {
      "cardHolderName": "Luca Colussi",
      "cardNumber": "4242424242424242",
      "totalAmount": 249.99
    }
  }
  ```
  **Response 201**
  ```json
  {
    "message": "Itinerario con scalo acquistato con successo",
    "tickets": {
      "firstFlight": [
        {
          "ticketId": 557,
          "flightId": 77
        }
      ],
      "secondFlight": [
        {
          "ticketId": 558,
          "flightId": 88
        }
      ]
    },
    "paymentStatus": "completed"
  }
  ```

- `GET /tickets/passenger/:passengerId` – list tickets for a specific passenger (self only). Auth: passenger JWT.

  **Response 200**
  ```json
  [
    {
      "id": 556,
      "flightId": 77,
      "flightCode": "SR207",
      "ticketClass": "Economy",
      "purchaseDate": "2024-03-25T10:22:00Z"
    }
  ]
  ```

- `GET /get/tickets` – list tickets for the authenticated passenger (ordered by purchase date). Auth: passenger JWT.

  **Response 200**
  ```json
  [
    {
      "id": 556,
      "flightCode": "SR207",
      "departureCity": "Rome",
      "arrivalCity": "Paris",
      "ticketClass": "Economy",
      "purchaseDate": "2024-03-25T10:22:00Z"
    }
  ]
  ```

### Admin (`adminRouter`)
- `DELETE /admin/users/:email` – remove a passenger and all related data (admin-only). Auth: admin passenger JWT.

  **Response 200**
  ```json
  {
    "message": "Utente eliminato con successo",
    "email": "test.passenger@example.com"
  }
  ```

- `GET /admin/users/:email/exists` – check if a passenger with the given email exists. Auth: admin passenger JWT.

  **Response 200**
  ```json
  {
    "email": "test.passenger@example.com",
    "exists": true
  }
  ```


##  Authentication & Security Management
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

##  Frontend Architecture Snapshot
SkyRoute ships as an Angular SPA built with standalone components, `@angular/router` for navigation, and Tailwind for styling. Booking state such as search filters, chosen seats, and cart totals is kept inside services (and mirrored in `localStorage`) so the multi-step journey stays reactive even on refresh.

- **Primary components**
  - `AppComponent` drives layout and header; `CityAutocompleteComponent` provides the shared search input.
  - Public/auth pages: `HomeComponent`, `LoginComponent`, `RegisterComponent`.
  - Booking flow: `FlightsComponent`, `SeatsComponent`, `SeatsSelectionComponent`, `TicketClassSelectionComponent`, `StopoverBookingComponent`, `StopoverSeatsComponent`, `LuggagesComponent`, `PaymentComponent`, `TicketComponent` cover discovery, seat choice, ancillaries, and recap.
  - Passenger area: `UserPageComponent` presents tickets, traveller data, and saved extras.
  - Airline tools: `AirlineDashboardComponent` and `FirstLoginPasswordChangeComponent` handle fleet/route management and onboarding.
  - Administration: `PanelComponent` exposes the protected admin console.

- **Services**
  - `AuthService` handles login, refresh, and the in-memory user snapshot.
  - `FlightService` fetches public flights and detailed records; `SearchService` stores the active search filters.
  - `PriceService` computes cart subtotals, seat surcharges, and extras totals.
  - `AirlineService` wraps dashboard endpoints for fleet, routes, pricing, and stats.
  - `AdminService` centralises calls to the admin panel APIs.
  - `CityService` supplies autocomplete suggestions for cities and airports.

- **Application routes (`app.routes.ts`)**
  - `/` redirects to `/home`.
  - `/home`, `/login`, `/register`, `/flights`, `/seats`, `/seats-selection`, `/luggages`, `/payment`, `/ticket`, `/stopover-booking`, `/user-page`, `/airline-dashboard`, `/first-login-password-change` render the booking and passenger areas and are guarded by `NonAdminGuard` to block pure admin accounts.
  - `/panel` maps to `PanelComponent` behind `AdminGuard` (admin-only).
  - Booking routes such as `/seats` and `/payment` consume shared service state (selected seats, extras, totals); guards ensure steps are visited in sequence with a valid authenticated passenger when required.



##  Application Workflow 

### Example Walkthroughs

#### Airline management workflow
Whenever an airline manager signs in, the dashboard guides them through fleet monitoring, route configuration, publishing flights, and extra services.

<div style="page-break-inside: avoid; break-inside: avoid;">
  <h4>Statistics</h4>
  <p align="center"><img src="Screenshots/Statistics.png" alt="Airline statistics dashboard" width="720" /></p>
</div>

<div style="page-break-inside: avoid; break-inside: avoid;">
  <h4>Aircraft management</h4>
  <p align="center"><img src="Screenshots/Management.png" alt="Airline management hub" width="720" /></p>
  <p align="center"><img src="Screenshots/Management2.png" alt="Airline management secondary view" width="720" /></p>
</div>

<div style="page-break-inside: avoid; break-inside: avoid;">
  <h4>Routes</h4>
  <p align="center"><img src="Screenshots/Routes.png" alt="Routes configuration screen" width="720" /></p>
</div>

<div style="page-break-inside: avoid; break-inside: avoid;">
  <h4>Flights</h4>
  <p align="center"><img src="Screenshots/Flights.png" alt="Flights publishing screen" width="720" /></p>
</div>

<div style="page-break-inside: avoid; break-inside: avoid;">
  <h4>Extras</h4>
  <p align="center"><img src="Screenshots/Extras.png" alt="Extras catalog management" width="720" /></p>
</div>

#### User workflow
Guests start from the public landing page, search flights, select seats and extras, and complete payment before reviewing their ticket summary.

<div style="page-break-inside: avoid; break-inside: avoid;">
  <h4>Home page</h4>
  <p align="center"><img src="Screenshots/Home.png" alt="Home landing page" width="720" /></p>
</div>

<div style="page-break-inside: avoid; break-inside: avoid;">
  <h4>Flight search</h4>
  <p align="center"><img src="Screenshots/Search.png" alt="Flight search with filters" width="720" /></p>
</div>

<div style="page-break-inside: avoid; break-inside: avoid;">
  <h4>Seat selection</h4>
  <p align="center"><img src="Screenshots/Seats.png" alt="Seat selection step" width="720" /></p>
</div>

<div style="page-break-inside: avoid; break-inside: avoid;">
  <h4>Extras selection</h4>
  <p align="center"><img src="Screenshots/Choose.png" alt="Extras selection modal" width="720" /></p>
</div>

<div style="page-break-inside: avoid; break-inside: avoid;">
  <h4>Payment</h4>
  <p align="center"><img src="Screenshots/Payment.png" alt="Payment confirmation screen" width="720" /></p>
</div>

<div style="page-break-inside: avoid; break-inside: avoid;">
  <h4>Ticket summary</h4>
  <p align="center"><img src="Screenshots/Resume.png" alt="Ticket resume page" width="720" /></p>
</div>

#### Admin workflow
Administrators manage airlines, airports, extras, and passenger accounts from a dedicated control panel.

<div style="page-break-inside: avoid; break-inside: avoid;">
  <h4>Admin dashboard</h4>
  <p align="center"><img src="Screenshots/Admin1.png" alt="Admin management panel" width="720" /></p>
</div>

<div style="page-break-inside: avoid; break-inside: avoid;">
  <h4>Airline provisioning</h4>
  <p>When the admin registers a new airline they can configure features and assign a temporary password; the airline must then set a personal password at first login.</p>
<p align="center"><img src="Screenshots/Admin2.png" alt="Admin user maintenance panel" width="720" /></p>
</div>

Docker Run Instructions
============================================

Prerequisites
-------------
- Docker Desktop (or Docker Engine) with Compose v2 enabled

Start the Application
---------------------
1. From the project root run `docker compose --profile TAW up -d --build`.
2. Monitor startup with `docker compose --profile TAW logs -f` until the services report they are ready.
3. Access the Angular frontend at http://localhost:4200.
4. The Node/Express API is available at http://localhost:5001.

Shutdown & Cleanup
------------------
- Stop the stack: `docker compose --profile TAW down`
- Remove containers and rebuild from scratch: `docker compose --profile TAW up -d --build --force-recreate`
- Reset the database (drops the persistent volume): `docker compose down -v` followed by the usual `up` command.

Useful Helpers
--------------
- Check container status: `docker compose ps`
- Follow only the backend logs: `docker compose --profile TAW logs backend-node`
- Postgres is exposed on localhost:5433 with credentials `postgres` / `postgres`
