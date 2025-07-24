-- Tabella City
CREATE TABLE "City" (
    "id" SERIAL PRIMARY KEY,
    "name" VARCHAR(255) NOT NULL
);

-- Tabella Airline
CREATE TABLE "Airline" (
    "id" SERIAL PRIMARY KEY,
    "name" VARCHAR(255) NOT NULL,
    "iataCode" VARCHAR(3) NOT NULL UNIQUE,
    "icaoCode" VARCHAR(4) NOT NULL UNIQUE,
    "country" VARCHAR(255) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "passwordHash" VARCHAR(255) NOT NULL,
    "requestStatus" VARCHAR(50) NOT NULL DEFAULT 'pending'
);

-- Tabella Extra
CREATE TABLE "Extra" (
    "id" SERIAL PRIMARY KEY,
    "name" VARCHAR(255) NOT NULL,
    "description" VARCHAR(500),
    "type" VARCHAR(50) NOT NULL
);

-- Tabella Passenger
CREATE TABLE "Passenger" (
    "id" SERIAL PRIMARY KEY,
    "firstName" VARCHAR(255) NOT NULL,
    "lastName" VARCHAR(255) NOT NULL,
    "email" VARCHAR(255) NOT NULL UNIQUE,
    "passwordHash" VARCHAR(255) NOT NULL,
    "birthDate" DATE NOT NULL
);

-- Tabella Airplane
CREATE TABLE "Airplane" (
    "registration" VARCHAR(255) PRIMARY KEY,
    "model" VARCHAR(255) NOT NULL,
    "hasWifi" BOOLEAN NOT NULL,
    "idAirline" INT NOT NULL,
    FOREIGN KEY ("idAirline") REFERENCES "Airline"("id")
);

-- Tabella AirplaneConfiguration (nuova)
CREATE TABLE "AirplaneConfiguration" (
    "id" SERIAL PRIMARY KEY,
    "idAirplane" VARCHAR(255) NOT NULL,
    "totalRows" INT NOT NULL,
    "seatsPerRow" INT NOT NULL,
    "firstClassRows" INT NOT NULL DEFAULT 0,
    "businessClassRows" INT NOT NULL DEFAULT 0,
    "economyClassRows" INT NOT NULL DEFAULT 0,
    "firstClassPrice" DECIMAL(10, 2) NOT NULL DEFAULT 0,
    "businessClassPrice" DECIMAL(10, 2) NOT NULL DEFAULT 0,
    "economyClassPrice" DECIMAL(10, 2) NOT NULL DEFAULT 0,
    FOREIGN KEY ("idAirplane") REFERENCES "Airplane"("registration")
);

-- Tabella Seat
CREATE TABLE "Seat" (
    "id" SERIAL PRIMARY KEY,
    "rowNumber" INT NOT NULL,
    "seatLetter" CHAR(1) NOT NULL,
    "hasMoreSpace" BOOLEAN NOT NULL,
    "seatClass" VARCHAR(15) NOT NULL DEFAULT 'economy',
    "idAirplane" VARCHAR(255) NOT NULL,
    FOREIGN KEY ("idAirplane") REFERENCES "Airplane"("registration"),
    UNIQUE ("idAirplane", "rowNumber", "seatLetter")
);

-- Tabella Airport
CREATE TABLE "Airport" (
    "id" SERIAL PRIMARY KEY,
    "name" VARCHAR(255) NOT NULL,
    "idCity" INT NOT NULL,
    FOREIGN KEY ("idCity") REFERENCES "City"("id")
);

-- Tabella Route
CREATE TABLE "Route" (
    "id" SERIAL PRIMARY KEY,
    "departureCity" INT NOT NULL,
    "arrivalCity" INT NOT NULL,
    FOREIGN KEY ("departureCity") REFERENCES "City"("id"),
    FOREIGN KEY ("arrivalCity") REFERENCES "City"("id"),
    CHECK ("departureCity" != "arrivalCity")
);

-- Tabella Flight (modificata per avere id come PK)
CREATE TABLE "Flight" (
    "id" SERIAL PRIMARY KEY,
    "flightCode" VARCHAR(255) NOT NULL,
    "departureRealTime" TIMESTAMP WITH TIME ZONE NOT NULL,
    "arrivalRealTime" TIMESTAMP WITH TIME ZONE NOT NULL,
    "departureTime" TIMESTAMP WITH TIME ZONE,
    "arrivalTime" TIMESTAMP WITH TIME ZONE,
    "idRoute" INT NOT NULL,
    "idAirplane" VARCHAR(255) NOT NULL,
    "economyPrice" DECIMAL(10, 2) CHECK ("economyPrice" IS NULL OR "economyPrice" >= 0),
    "firstClassPrice" DECIMAL(10, 2) CHECK ("firstClassPrice" IS NULL OR "firstClassPrice" >= 0),
    "businessPrice" DECIMAL(10, 2) CHECK ("businessPrice" IS NULL OR "businessPrice" >= 0),
    FOREIGN KEY ("idRoute") REFERENCES "Route"("id"),
    FOREIGN KEY ("idAirplane") REFERENCES "Airplane"("registration"),
    CHECK ("arrivalRealTime" >= "departureRealTime"),
    CHECK ("arrivalTime" IS NULL OR "departureTime" IS NULL OR "arrivalTime" >= "departureTime")
);

-- Tabella AirlineExtra (nuova)
CREATE TABLE "AirlineExtra" (
    "id" SERIAL PRIMARY KEY,
    "idAirline" INT NOT NULL,
    "idExtra" INT NOT NULL,
    "price" DECIMAL(10, 2),
    FOREIGN KEY ("idAirline") REFERENCES "Airline"("id"),
    FOREIGN KEY ("idExtra") REFERENCES "Extra"("id"),
    UNIQUE ("idAirline", "idExtra")
);

-- Tabella AirplaneExtra (nuova)
CREATE TABLE "AirplaneExtra" (
    "id" SERIAL PRIMARY KEY,
    "idAirplane" VARCHAR(255) NOT NULL,
    "idExtra" INT NOT NULL,
    "price" DECIMAL(10, 2),
    FOREIGN KEY ("idAirplane") REFERENCES "Airplane"("registration"),
    FOREIGN KEY ("idExtra") REFERENCES "Extra"("id"),
    UNIQUE ("idAirplane", "idExtra")
);

-- Tabella SeatExtra (nuova)
CREATE TABLE "SeatExtra" (
    "id" SERIAL PRIMARY KEY,
    "idSeat" INT NOT NULL,
    "idExtra" INT NOT NULL,
    "price" DECIMAL(10, 2),
    FOREIGN KEY ("idSeat") REFERENCES "Seat"("id"),
    FOREIGN KEY ("idExtra") REFERENCES "Extra"("id"),
    UNIQUE ("idSeat", "idExtra")
);

-- Tabella AirportExtra
CREATE TABLE "AirportExtra" (
    "id" SERIAL PRIMARY KEY,
    "idAirport" INT NOT NULL,
    "idExtra" INT NOT NULL,
    "price" DECIMAL(10, 2),
    FOREIGN KEY ("idAirport") REFERENCES "Airport"("id"),
    FOREIGN KEY ("idExtra") REFERENCES "Extra"("id"),
    UNIQUE ("idAirport", "idExtra")
);

-- Tabella AirlineRoute
CREATE TABLE "AirlineRoute" (
    "id" SERIAL PRIMARY KEY,
    "idAirline" INT NOT NULL,
    "idRoute" INT NOT NULL,
    FOREIGN KEY ("idAirline") REFERENCES "Airline"("id"),
    FOREIGN KEY ("idRoute") REFERENCES "Route"("id"),
    UNIQUE ("idAirline", "idRoute")
);

-- Tabella FlightExtra
CREATE TABLE "FlightExtra" (
    "id" SERIAL PRIMARY KEY,
    "idFlight" INT NOT NULL,
    "idExtra" INT NOT NULL,
    "price" DECIMAL(10, 2),
    FOREIGN KEY ("idFlight") REFERENCES "Flight"("id"),
    FOREIGN KEY ("idExtra") REFERENCES "Extra"("id"),
    UNIQUE ("idFlight", "idExtra")
);

-- Tabella Booking (nuova)
CREATE TABLE "Booking" (
    "id" SERIAL PRIMARY KEY,
    "bookingDate" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "idPassenger" INT NOT NULL,
    FOREIGN KEY ("idPassenger") REFERENCES "Passenger"("id")
);

-- Tabella Ticket
CREATE TABLE "Ticket" (
    "id" SERIAL PRIMARY KEY,
    "purchaseDate" TIMESTAMP WITH TIME ZONE NOT NULL,
    "ticketClass" VARCHAR(50) NOT NULL,
    "idPassenger" INT NOT NULL,
    "idFlight" INT NOT NULL,
    "idBooking" INT,
    "passengerFirstName" VARCHAR(255) NOT NULL,
    "passengerLastName" VARCHAR(255) NOT NULL,
    FOREIGN KEY ("idPassenger") REFERENCES "Passenger"("id"),
    FOREIGN KEY ("idFlight") REFERENCES "Flight"("id"),
    FOREIGN KEY ("idBooking") REFERENCES "Booking"("id")
);

-- Tabella BookedSeat
CREATE TABLE "BookedSeat" (
    "id" SERIAL PRIMARY KEY,
    "idSeat" INT NOT NULL,
    "idTicket" INT NOT NULL,
    FOREIGN KEY ("idSeat") REFERENCES "Seat"("id"),
    FOREIGN KEY ("idTicket") REFERENCES "Ticket"("id"),
    UNIQUE ("idTicket", "idSeat")
);

-- Tabella TicketExtra
CREATE TABLE "TicketExtra" (
    "id" SERIAL PRIMARY KEY,
    "idTicket" INT NOT NULL,
    "idExtra" INT NOT NULL,
    "price" DECIMAL(10, 2),
    FOREIGN KEY ("idTicket") REFERENCES "Ticket"("id"),
    FOREIGN KEY ("idExtra") REFERENCES "Extra"("id"),
    UNIQUE ("idTicket", "idExtra")
);


-- Inserimento città
INSERT INTO "City" ("name") VALUES 
('Roma'), ('Milano'), ('Parigi'), ('Londra'), ('New York'), ('Tokyo');

-- Inserimento compagnie aeree
INSERT INTO "Airline" ("name", "iataCode", "icaoCode", "country", "email", "passwordHash", "requestStatus") VALUES
('Air Italia', 'AI', 'AIT', 'Italia', 'info@airitalia.com', '$2b$12$FGDRqQOUEoYkwtpIzL0.pO91p.xABGG1q.YJ1Zc5NRcku1wWXjHq.', 'pending'),
('Euro Wings', 'EW', 'EWG', 'Germania', 'contact@euro-wings.com', '$2b$12$FGDRqQOUEoYkwtpIzL0.pO91p.xABGG1q.YJ1Zc5NRcku1wWXjHq.', 'pending'),
('Global Air', 'GA', 'GAL', 'USA', 'support@globalair.com', '$2b$12$FGDRqQOUEoYkwtpIzL0.pO91p.xABGG1q.YJ1Zc5NRcku1wWXjHq.', 'pending');

-- Inserimento extra
INSERT INTO "Extra" ("name", "description", "type") VALUES
('Bagaglio da stiva', 'Bagaglio da stiva standard', 'airline'),
('Bagaglio a mano extra', 'Bagaglio a mano aggiuntivo', 'airline'),
('Posto con spazio extra', 'Posto con spazio extra per le gambe', 'seat'),
('Selezione del posto', 'Selezione anticipata del posto a sedere', 'airline'),
('Priority boarding', 'Imbarco prioritario', 'airline'),
('Snack a bordo', 'Cibo e bevande durante il volo', 'flight'),
('Wi-Fi a bordo', 'Accesso WiFi durante il volo', 'airplane'),
('Accesso lounge', 'Accesso alla sala VIP dell''aeroporto', 'airport'),
('Assicurazione viaggio', 'Copertura assicurativa per il volo', 'ticket'),
('Fast track sicurezza', 'Corsia rapida ai controlli di sicurezza', 'airport');

-- Inserimento passeggeri
INSERT INTO "Passenger" ("firstName", "lastName", "email", "passwordHash", "birthDate") VALUES
('Mario', 'Rossi', 'mario.rossi@email.com', '$2b$12$FGDRqQOUEoYkwtpIzL0.pO91p.xABGG1q.YJ1Zc5NRcku1wWXjHq.', '1985-06-15'),
('Luigi', 'Bianchi', 'luigi.bianchi@email.com', '$2b$12$FGDRqQOUEoYkwtpIzL0.pO91p.xABGG1q.YJ1Zc5NRcku1wWXjHq.', '1990-03-22'),
('Sophie', 'Martin', 'sophie.martin@email.com', '$2b$12$FGDRqQOUEoYkwtpIzL0.pO91p.xABGG1q.YJ1Zc5NRcku1wWXjHq.', '1988-11-05'),
('Professor', 'Test', 'test@gmail.com', '$2b$12$FGDRqQOUEoYkwtpIzL0.pO91p.xABGG1q.YJ1Zc5NRcku1wWXjHq.', '1975-01-01');

-- Inserimento aerei
INSERT INTO "Airplane" ("registration", "model", "hasWifi", "idAirline") VALUES
('EI-DUA', 'Boeing 737-800', TRUE, 1),
('D-ABYZ', 'Airbus A320', TRUE, 2),
('N123GA', 'Boeing 787 Dreamliner', TRUE, 3);

-- Inserimento configurazioni aereo
INSERT INTO "AirplaneConfiguration" ("idAirplane", "totalRows", "seatsPerRow", "firstClassRows", "businessClassRows", "economyClassRows", "firstClassPrice", "businessClassPrice", "economyClassPrice") VALUES
('EI-DUA', 10, 6, 1, 2, 7, 150.00, 100.00, 50.00),
('D-ABYZ', 12, 6, 2, 2, 8, 180.00, 120.00, 60.00),
('N123GA', 20, 8, 3, 4, 13, 250.00, 180.00, 80.00);

-- Inserimento posti a sedere
INSERT INTO "Seat" ("rowNumber", "seatLetter", "hasMoreSpace", "seatClass", "idAirplane") VALUES
(1, 'A', TRUE, 'first', 'EI-DUA'),
(1, 'B', FALSE, 'first', 'EI-DUA'),
(1, 'C', FALSE, 'first', 'EI-DUA'),
(2, 'A', FALSE, 'business', 'EI-DUA'),
(2, 'B', FALSE, 'business', 'EI-DUA'),
(2, 'C', FALSE, 'business', 'EI-DUA'),
(3, 'A', FALSE, 'economy', 'EI-DUA'),
(3, 'B', FALSE, 'economy', 'EI-DUA'),
(3, 'C', FALSE, 'economy', 'EI-DUA');

-- Inserimento aeroporti
INSERT INTO "Airport" ("name", "idCity") VALUES
('Fiumicino', 1),
('Malpensa', 2),
('Charles de Gaulle', 3),
('Heathrow', 4),
('JFK', 5),
('Narita', 6);

-- Inserimento rotte
INSERT INTO "Route" ("departureCity", "arrivalCity") VALUES
(1, 2), -- Roma -> Milano
(2, 3), -- Milano -> Parigi
(3, 4), -- Parigi -> Londra
(4, 5), -- Londra -> New York
(5, 6), -- New York -> Tokyo
(1, 5); -- Roma -> New York

-- Inserimento voli
INSERT INTO "Flight" ("flightCode", "departureRealTime", "arrivalRealTime", "idRoute", "idAirplane", "economyPrice", "businessPrice", "firstClassPrice") VALUES
('AI123', '2023-12-15 08:00:00+01', '2023-12-15 09:15:00+01', 1, 'EI-DUA', 99.99, 199.99, 299.99),
('EW456', '2023-12-16 10:30:00+01', '2023-12-16 12:00:00+01', 2, 'D-ABYZ', 129.99, 229.99, 329.99),
('GA789', '2023-12-17 14:00:00+00', '2023-12-17 20:00:00-05', 4, 'N123GA', 499.99, 799.99, 1299.99),
('AI789', '2023-12-18 11:00:00+01', '2023-12-18 17:30:00-05', 6, 'EI-DUA', 399.99, 699.99, 999.99);

-- Inserimento associazioni compagnia-rotta
INSERT INTO "AirlineRoute" ("idAirline", "idRoute") VALUES
(1, 1), (1, 6), -- Air Italia vola su Roma-Milano e Roma-New York
(2, 2), (2, 3), -- Euro Wings vola su Milano-Parigi e Parigi-Londra
(3, 4), (3, 5); -- Global Air vola su Londra-New York e New York-Tokyo

-- Inserimento degli extra compagnie aeree
INSERT INTO "AirlineExtra" ("idAirline", "idExtra", "price") VALUES
(1, 1, 50.00), -- Bagaglio da stiva per Air Italia
(1, 2, 20.00), -- Bagaglio a mano extra per Air Italia
(1, 4, 15.00), -- Selezione posto per Air Italia
(1, 5, 12.00), -- Priority boarding per Air Italia
(2, 1, 50.00), -- Bagaglio da stiva per Euro Wings
(2, 5, 12.00), -- Priority boarding per Euro Wings
(3, 1, 50.00), -- Bagaglio da stiva per Global Air
(3, 2, 20.00); -- Bagaglio a mano extra per Global Air

-- Inserimento degli extra aereo
INSERT INTO "AirplaneExtra" ("idAirplane", "idExtra", "price") VALUES
('EI-DUA', 7, 10.00), -- WiFi a bordo per Boeing 737-800
('D-ABYZ', 7, 10.00), -- WiFi a bordo per Airbus A320
('N123GA', 7, 10.00); -- WiFi a bordo per Boeing 787

-- Inserimento degli extra posti
INSERT INTO "SeatExtra" ("idSeat", "idExtra", "price") VALUES
(1, 3, 30.00); -- Posto con spazio extra (1A)

-- Inserimento extra aeroportuali
INSERT INTO "AirportExtra" ("idAirport", "idExtra", "price") VALUES
(1, 8, 35.00), -- Accesso lounge a Fiumicino
(1, 10, 15.00), -- Fast track a Fiumicino
(2, 8, 35.00), -- Accesso lounge a Malpensa
(2, 10, 15.00), -- Fast track a Malpensa
(5, 8, 35.00), -- Accesso lounge a JFK
(5, 10, 15.00); -- Fast track a JFK

-- Inserimento degli extra volo
INSERT INTO "FlightExtra" ("idFlight", "idExtra", "price") VALUES
(1, 6, 8.00), -- Snack a bordo per volo AI123
(3, 6, 8.00); -- Snack a bordo per volo GA789

-- Inserimento prenotazione per Professor Test
INSERT INTO "Booking" ("bookingDate", "idPassenger") VALUES
(CURRENT_TIMESTAMP, 4);

-- Inserimento biglietti (nota: i numeri ID corrispondono agli ID Flight corretti)
INSERT INTO "Ticket" ("purchaseDate", "ticketClass", "idPassenger", "idFlight", "passengerFirstName", "passengerLastName", "idBooking") VALUES
('2023-12-15 10:00:00+01', 'Economy', 1, 1, 'Mario', 'Rossi', NULL),
('2023-12-16 12:00:00+01', 'Business', 2, 2, 'Luigi', 'Bianchi', NULL),
('2023-12-17 16:00:00+00', 'First Class', 3, 3, 'Sophie', 'Martin', NULL),
(CURRENT_TIMESTAMP, 'Economy', 4, 1, 'Professor', 'Test', 1),
(CURRENT_TIMESTAMP, 'Business', 4, 2, 'Professor', 'Test', 1),
(CURRENT_TIMESTAMP, 'First Class', 4, 3, 'Professor', 'Test', 1);

-- Inserimento posti prenotati (assumendo gli ID dei biglietti da 1 a 6)
INSERT INTO "BookedSeat" ("idSeat", "idTicket") VALUES
(1, 1), -- Mario Rossi posto 1A
(2, 2), -- Luigi Bianchi posto 1B
(3, 3), -- Sophie Martin posto 1C
(1, 4), -- Professor Test posto 1A
(2, 5), -- Professor Test posto 1B
(3, 6); -- Professor Test posto 1C

-- Inserimento extra per biglietti
INSERT INTO "TicketExtra" ("idTicket", "idExtra", "price") VALUES
(1, 9, 25.00), -- Assicurazione viaggio per Mario
(2, 9, 25.00), -- Assicurazione viaggio per Luigi
(3, 9, 25.00), -- Assicurazione viaggio per Sophie
(4, 9, 25.00), -- Assicurazione viaggio per Professor Test (biglietto 1)
(5, 9, 25.00), -- Assicurazione viaggio per Professor Test (biglietto 2)
(6, 9, 25.00); -- Assicurazione viaggio per Professor Test (biglietto 3)