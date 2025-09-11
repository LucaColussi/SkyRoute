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

-- Estensioni utili
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Tabella Passenger
CREATE TABLE "Passenger" (
    "id" SERIAL PRIMARY KEY,
    "firstName" VARCHAR(255) NOT NULL,
    "lastName" VARCHAR(255) NOT NULL,
    "email" VARCHAR(255) NOT NULL UNIQUE,
    "passwordHash" VARCHAR(255) NOT NULL,
    "birthDate" DATE NOT NULL,
    "isAdmin" BOOLEAN NOT NULL DEFAULT FALSE
);

-- Tabella Airplane
CREATE TABLE "Airplane" (
    "registration" VARCHAR(255) PRIMARY KEY,
    "model" VARCHAR(255) NOT NULL,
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
    "seatSelectionPrice" DECIMAL(10, 2) DEFAULT 0.00,
    "isSeatManuallySelected" BOOLEAN DEFAULT FALSE,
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


-- =============================
-- Indici e vincoli aggiuntivi
-- =============================

-- Unicità a livello DB per evitare duplicati gestiti solo da applicazione
ALTER TABLE "Flight" ADD CONSTRAINT flight_flightcode_unique UNIQUE ("flightCode");
ALTER TABLE "Airline" ADD CONSTRAINT airline_email_unique UNIQUE ("email");

-- Indici per migliorare performance di JOIN e filtri frequenti
CREATE INDEX IF NOT EXISTS idx_city_name ON "City"("name");
CREATE INDEX IF NOT EXISTS idx_airport_idcity ON "Airport"("idCity");

CREATE INDEX IF NOT EXISTS idx_airplane_idairline ON "Airplane"("idAirline");
CREATE INDEX IF NOT EXISTS idx_seat_idairplane ON "Seat"("idAirplane");

CREATE INDEX IF NOT EXISTS idx_flight_idroute ON "Flight"("idRoute");
CREATE INDEX IF NOT EXISTS idx_flight_idairplane ON "Flight"("idAirplane");
CREATE INDEX IF NOT EXISTS idx_flight_economyprice ON "Flight"("economyPrice");
CREATE INDEX IF NOT EXISTS idx_flight_flightcode ON "Flight"("flightCode");

CREATE INDEX IF NOT EXISTS idx_ticket_idpassenger ON "Ticket"("idPassenger");
CREATE INDEX IF NOT EXISTS idx_ticket_idflight ON "Ticket"("idFlight");

CREATE INDEX IF NOT EXISTS idx_bookedseat_idseat ON "BookedSeat"("idSeat");
CREATE INDEX IF NOT EXISTS idx_bookedseat_idticket ON "BookedSeat"("idTicket");

CREATE INDEX IF NOT EXISTS idx_airlineroute_idairline ON "AirlineRoute"("idAirline");
CREATE INDEX IF NOT EXISTS idx_airlineroute_idroute ON "AirlineRoute"("idRoute");

CREATE INDEX IF NOT EXISTS idx_airlineextra_idairline ON "AirlineExtra"("idAirline");
CREATE INDEX IF NOT EXISTS idx_flightextra_idflight ON "FlightExtra"("idFlight");
CREATE INDEX IF NOT EXISTS idx_airportextra_idairport ON "AirportExtra"("idAirport");

-- ==============================================
-- Trigger per prevenire doppie prenotazioni posto
-- ed assicurare coerenza posto-volo
-- ==============================================

-- Funzione trigger: rifiuta prenotazione se il posto è già occupato sullo stesso volo
-- e se il posto non appartiene all'aeromobile del volo del biglietto
CREATE OR REPLACE FUNCTION trg_check_booked_seat()
RETURNS TRIGGER AS $$
DECLARE
    v_flight_id INT;
    v_flight_airplane VARCHAR(255);
    v_seat_airplane   VARCHAR(255);
    v_exists INT;
BEGIN
    -- Recupera volo del biglietto
    SELECT "idFlight" INTO v_flight_id FROM "Ticket" WHERE "id" = NEW."idTicket";
    IF v_flight_id IS NULL THEN
        RAISE EXCEPTION 'Ticket % non esiste o non ha idFlight valido', NEW."idTicket";
    END IF;

    -- Aeromobile del volo
    SELECT "idAirplane" INTO v_flight_airplane FROM "Flight" WHERE "id" = v_flight_id;
    -- Aeromobile del posto
    SELECT "idAirplane" INTO v_seat_airplane FROM "Seat" WHERE "id" = NEW."idSeat";

    -- Coerenza posto-volo (stesso aeromobile)
    IF v_flight_airplane IS NULL OR v_seat_airplane IS NULL OR v_flight_airplane <> v_seat_airplane THEN
        RAISE EXCEPTION 'Il posto % non appartiene all''aeromobile del volo %', NEW."idSeat", v_flight_id;
    END IF;

    -- Doppia prenotazione sullo stesso volo
    SELECT COUNT(*)
      INTO v_exists
      FROM "BookedSeat" bs
      JOIN "Ticket" t ON t."id" = bs."idTicket"
     WHERE bs."idSeat" = NEW."idSeat"
       AND t."idFlight" = v_flight_id
       AND (TG_OP = 'INSERT' OR bs."id" <> NEW."id");

    IF v_exists > 0 THEN
        RAISE EXCEPTION 'Il posto % è già prenotato per questo volo', NEW."idSeat";
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_prevent_double_booking ON "BookedSeat";
CREATE TRIGGER trg_prevent_double_booking
BEFORE INSERT OR UPDATE ON "BookedSeat"
FOR EACH ROW EXECUTE FUNCTION trg_check_booked_seat();


-- Inserimento città
INSERT INTO "City" ("name") VALUES 
('Roma'), ('Milano'), ('Parigi'), ('Londra'), ('New York'), ('Tokyo');

-- NOTA: Le password temporanee sono documentate nei commenti ma salvate cifrate (bcrypt) in DB.
-- Air Italia (email: info@airitalia.com) - PASSWORD TEMP: airitalia
-- Euro Wings (email: contact@euro-wings.com) - PASSWORD TEMP: eurowings
-- Global Air (email: support@globalair.com) - PASSWORD TEMP: globalair
INSERT INTO "Airline" ("name", "iataCode", "icaoCode", "country", "email", "passwordHash", "requestStatus") VALUES
('Air Italia', 'AI', 'AIT', 'Italia', 'info@airitalia.com', crypt('airitalia', gen_salt('bf', 12)), 'accepted'),
('Euro Wings', 'EW', 'EWG', 'Germania', 'contact@euro-wings.com', crypt('eurowings', gen_salt('bf', 12)), 'accepted'),
('Global Air', 'GA', 'GAL', 'USA', 'support@globalair.com', crypt('globalair', gen_salt('bf', 12)), 'accepted');

-- Inserimento extra
INSERT INTO "Extra" ("name", "description", "type") VALUES
('Bagaglio da stiva', 'Bagaglio da stiva standard', 'airline'),
('Bagaglio a mano extra', 'Bagaglio a mano aggiuntivo', 'airline'),
('Posto con spazio extra', 'Posto con spazio extra per le gambe', 'seat'),
('Priority boarding', 'Imbarco prioritario', 'airline'),
('Snack a bordo', 'Cibo e bevande durante il volo', 'flight'),
('Accesso lounge', 'Accesso alla sala VIP dell''aeroporto', 'airport'),
('Assicurazione viaggio', 'Copertura assicurativa per il volo', 'ticket'),
('Fast track sicurezza', 'Corsia rapida ai controlli di sicurezza', 'airport');

-- Inserimento passeggeri
INSERT INTO "Passenger" ("firstName", "lastName", "email", "passwordHash", "birthDate") VALUES
('Mario', 'Rossi', 'mario.rossi@email.com', '$2b$12$FGDRqQOUEoYkwtpIzL0.pO91p.xABGG1q.YJ1Zc5NRcku1wWXjHq.', '1985-06-15'),
('Luigi', 'Bianchi', 'luigi.bianchi@email.com', '$2b$12$FGDRqQOUEoYkwtpIzL0.pO91p.xABGG1q.YJ1Zc5NRcku1wWXjHq.', '1990-03-22'),
('Sophie', 'Martin', 'sophie.martin@email.com', '$2b$12$FGDRqQOUEoYkwtpIzL0.pO91p.xABGG1q.YJ1Zc5NRcku1wWXjHq.', '1988-11-05'),
('Professor', 'Test', 'test@gmail.com', '$2b$12$FGDRqQOUEoYkwtpIzL0.pO91p.xABGG1q.YJ1Zc5NRcku1wWXjHq.', '1975-01-01');

-- Admin user (email: admin@gmail.com, password: admin)
INSERT INTO "Passenger" ("firstName", "lastName", "email", "passwordHash", "birthDate", "isAdmin") VALUES
('Admin', 'User', 'admin@gmail.com', crypt('admin', gen_salt('bf', 12)), '1970-01-01', TRUE);

INSERT INTO "Airplane" ("registration", "model", "idAirline") VALUES
('EI-DUA', 'Boeing 737-800', 1),
('D-ABYZ', 'Airbus A320', 2),
('N123GA', 'Boeing 787 Dreamliner', 3);

-- Inserimento configurazioni aereo
INSERT INTO "AirplaneConfiguration" ("idAirplane", "totalRows", "seatsPerRow", "firstClassRows", "businessClassRows", "economyClassRows", "firstClassPrice", "businessClassPrice", "economyClassPrice") VALUES
('EI-DUA', 10, 6, 1, 2, 7, 150.00, 100.00, 50.00),
('D-ABYZ', 12, 6, 2, 2, 8, 180.00, 120.00, 60.00),
('N123GA', 20, 8, 3, 4, 13, 250.00, 180.00, 80.00);

-- Inserimento posti a sedere
INSERT INTO "Seat" ("rowNumber", "seatLetter", "hasMoreSpace", "seatClass", "idAirplane") VALUES
-- EI-DUA (Boeing 737-800) - 10 file, 6 posti per fila
-- First Class (fila 1)
(1, 'A', TRUE, 'first', 'EI-DUA'),
(1, 'B', FALSE, 'first', 'EI-DUA'),
(1, 'C', FALSE, 'first', 'EI-DUA'),
(1, 'D', FALSE, 'first', 'EI-DUA'),
(1, 'E', FALSE, 'first', 'EI-DUA'),
(1, 'F', TRUE, 'first', 'EI-DUA'),
-- Business Class (file 2-3)
(2, 'A', TRUE, 'business', 'EI-DUA'),
(2, 'B', FALSE, 'business', 'EI-DUA'),
(2, 'C', FALSE, 'business', 'EI-DUA'),
(2, 'D', FALSE, 'business', 'EI-DUA'),
(2, 'E', FALSE, 'business', 'EI-DUA'),
(2, 'F', TRUE, 'business', 'EI-DUA'),
(3, 'A', TRUE, 'business', 'EI-DUA'),
(3, 'B', FALSE, 'business', 'EI-DUA'),
(3, 'C', FALSE, 'business', 'EI-DUA'),
(3, 'D', FALSE, 'business', 'EI-DUA'),
(3, 'E', FALSE, 'business', 'EI-DUA'),
(3, 'F', TRUE, 'business', 'EI-DUA'),
-- Economy Class (file 4-10)
(4, 'A', TRUE, 'economy', 'EI-DUA'),
(4, 'B', FALSE, 'economy', 'EI-DUA'),
(4, 'C', FALSE, 'economy', 'EI-DUA'),
(4, 'D', FALSE, 'economy', 'EI-DUA'),
(4, 'E', FALSE, 'economy', 'EI-DUA'),
(4, 'F', TRUE, 'economy', 'EI-DUA'),
(5, 'A', TRUE, 'economy', 'EI-DUA'),
(5, 'B', FALSE, 'economy', 'EI-DUA'),
(5, 'C', FALSE, 'economy', 'EI-DUA'),
(5, 'D', FALSE, 'economy', 'EI-DUA'),
(5, 'E', FALSE, 'economy', 'EI-DUA'),
(5, 'F', TRUE, 'economy', 'EI-DUA'),
(6, 'A', TRUE, 'economy', 'EI-DUA'),
(6, 'B', FALSE, 'economy', 'EI-DUA'),
(6, 'C', FALSE, 'economy', 'EI-DUA'),
(6, 'D', FALSE, 'economy', 'EI-DUA'),
(6, 'E', FALSE, 'economy', 'EI-DUA'),
(6, 'F', TRUE, 'economy', 'EI-DUA'),
(7, 'A', TRUE, 'economy', 'EI-DUA'),
(7, 'B', FALSE, 'economy', 'EI-DUA'),
(7, 'C', FALSE, 'economy', 'EI-DUA'),
(7, 'D', FALSE, 'economy', 'EI-DUA'),
(7, 'E', FALSE, 'economy', 'EI-DUA'),
(7, 'F', TRUE, 'economy', 'EI-DUA'),
(8, 'A', TRUE, 'economy', 'EI-DUA'),
(8, 'B', FALSE, 'economy', 'EI-DUA'),
(8, 'C', FALSE, 'economy', 'EI-DUA'),
(8, 'D', FALSE, 'economy', 'EI-DUA'),
(8, 'E', FALSE, 'economy', 'EI-DUA'),
(8, 'F', TRUE, 'economy', 'EI-DUA'),
(9, 'A', TRUE, 'economy', 'EI-DUA'),
(9, 'B', FALSE, 'economy', 'EI-DUA'),
(9, 'C', FALSE, 'economy', 'EI-DUA'),
(9, 'D', FALSE, 'economy', 'EI-DUA'),
(9, 'E', FALSE, 'economy', 'EI-DUA'),
(9, 'F', TRUE, 'economy', 'EI-DUA'),
(10, 'A', TRUE, 'economy', 'EI-DUA'),
(10, 'B', FALSE, 'economy', 'EI-DUA'),
(10, 'C', FALSE, 'economy', 'EI-DUA'),
(10, 'D', FALSE, 'economy', 'EI-DUA'),
(10, 'E', FALSE, 'economy', 'EI-DUA'),
(10, 'F', TRUE, 'economy', 'EI-DUA'),

-- D-ABYZ (Airbus A320) - 12 file, 6 posti per fila
-- First Class (file 1-2)
(1, 'A', TRUE, 'first', 'D-ABYZ'),
(1, 'B', FALSE, 'first', 'D-ABYZ'),
(1, 'C', FALSE, 'first', 'D-ABYZ'),
(1, 'D', FALSE, 'first', 'D-ABYZ'),
(1, 'E', FALSE, 'first', 'D-ABYZ'),
(1, 'F', TRUE, 'first', 'D-ABYZ'),
(2, 'A', TRUE, 'first', 'D-ABYZ'),
(2, 'B', FALSE, 'first', 'D-ABYZ'),
(2, 'C', FALSE, 'first', 'D-ABYZ'),
(2, 'D', FALSE, 'first', 'D-ABYZ'),
(2, 'E', FALSE, 'first', 'D-ABYZ'),
(2, 'F', TRUE, 'first', 'D-ABYZ'),
-- Business Class (file 3-4)
(3, 'A', TRUE, 'business', 'D-ABYZ'),
(3, 'B', FALSE, 'business', 'D-ABYZ'),
(3, 'C', FALSE, 'business', 'D-ABYZ'),
(3, 'D', FALSE, 'business', 'D-ABYZ'),
(3, 'E', FALSE, 'business', 'D-ABYZ'),
(3, 'F', TRUE, 'business', 'D-ABYZ'),
(4, 'A', TRUE, 'business', 'D-ABYZ'),
(4, 'B', FALSE, 'business', 'D-ABYZ'),
(4, 'C', FALSE, 'business', 'D-ABYZ'),
(4, 'D', FALSE, 'business', 'D-ABYZ'),
(4, 'E', FALSE, 'business', 'D-ABYZ'),
(4, 'F', TRUE, 'business', 'D-ABYZ'),
-- Economy Class (file 5-12)
(5, 'A', TRUE, 'economy', 'D-ABYZ'),
(5, 'B', FALSE, 'economy', 'D-ABYZ'),
(5, 'C', FALSE, 'economy', 'D-ABYZ'),
(5, 'D', FALSE, 'economy', 'D-ABYZ'),
(5, 'E', FALSE, 'economy', 'D-ABYZ'),
(5, 'F', TRUE, 'economy', 'D-ABYZ'),
(6, 'A', TRUE, 'economy', 'D-ABYZ'),
(6, 'B', FALSE, 'economy', 'D-ABYZ'),
(6, 'C', FALSE, 'economy', 'D-ABYZ'),
(6, 'D', FALSE, 'economy', 'D-ABYZ'),
(6, 'E', FALSE, 'economy', 'D-ABYZ'),
(6, 'F', TRUE, 'economy', 'D-ABYZ'),
(7, 'A', TRUE, 'economy', 'D-ABYZ'),
(7, 'B', FALSE, 'economy', 'D-ABYZ'),
(7, 'C', FALSE, 'economy', 'D-ABYZ'),
(7, 'D', FALSE, 'economy', 'D-ABYZ'),
(7, 'E', FALSE, 'economy', 'D-ABYZ'),
(7, 'F', TRUE, 'economy', 'D-ABYZ'),
(8, 'A', TRUE, 'economy', 'D-ABYZ'),
(8, 'B', FALSE, 'economy', 'D-ABYZ'),
(8, 'C', FALSE, 'economy', 'D-ABYZ'),
(8, 'D', FALSE, 'economy', 'D-ABYZ'),
(8, 'E', FALSE, 'economy', 'D-ABYZ'),
(8, 'F', TRUE, 'economy', 'D-ABYZ'),
(9, 'A', TRUE, 'economy', 'D-ABYZ'),
(9, 'B', FALSE, 'economy', 'D-ABYZ'),
(9, 'C', FALSE, 'economy', 'D-ABYZ'),
(9, 'D', FALSE, 'economy', 'D-ABYZ'),
(9, 'E', FALSE, 'economy', 'D-ABYZ'),
(9, 'F', TRUE, 'economy', 'D-ABYZ'),
(10, 'A', TRUE, 'economy', 'D-ABYZ'),
(10, 'B', FALSE, 'economy', 'D-ABYZ'),
(10, 'C', FALSE, 'economy', 'D-ABYZ'),
(10, 'D', FALSE, 'economy', 'D-ABYZ'),
(10, 'E', FALSE, 'economy', 'D-ABYZ'),
(10, 'F', TRUE, 'economy', 'D-ABYZ'),
(11, 'A', TRUE, 'economy', 'D-ABYZ'),
(11, 'B', FALSE, 'economy', 'D-ABYZ'),
(11, 'C', FALSE, 'economy', 'D-ABYZ'),
(11, 'D', FALSE, 'economy', 'D-ABYZ'),
(11, 'E', FALSE, 'economy', 'D-ABYZ'),
(11, 'F', TRUE, 'economy', 'D-ABYZ'),
(12, 'A', TRUE, 'economy', 'D-ABYZ'),
(12, 'B', FALSE, 'economy', 'D-ABYZ'),
(12, 'C', FALSE, 'economy', 'D-ABYZ'),
(12, 'D', FALSE, 'economy', 'D-ABYZ'),
(12, 'E', FALSE, 'economy', 'D-ABYZ'),
(12, 'F', TRUE, 'economy', 'D-ABYZ'),

-- N123GA (Boeing 787 Dreamliner) - 20 file, 8 posti per fila
-- First Class (file 1-3)
(1, 'A', TRUE, 'first', 'N123GA'),
(1, 'B', FALSE, 'first', 'N123GA'),
(1, 'C', FALSE, 'first', 'N123GA'),
(1, 'D', FALSE, 'first', 'N123GA'),
(1, 'E', FALSE, 'first', 'N123GA'),
(1, 'F', FALSE, 'first', 'N123GA'),
(1, 'G', FALSE, 'first', 'N123GA'),
(1, 'H', TRUE, 'first', 'N123GA'),
(2, 'A', TRUE, 'first', 'N123GA'),
(2, 'B', FALSE, 'first', 'N123GA'),
(2, 'C', FALSE, 'first', 'N123GA'),
(2, 'D', FALSE, 'first', 'N123GA'),
(2, 'E', FALSE, 'first', 'N123GA'),
(2, 'F', FALSE, 'first', 'N123GA'),
(2, 'G', FALSE, 'first', 'N123GA'),
(2, 'H', TRUE, 'first', 'N123GA'),
(3, 'A', TRUE, 'first', 'N123GA'),
(3, 'B', FALSE, 'first', 'N123GA'),
(3, 'C', FALSE, 'first', 'N123GA'),
(3, 'D', FALSE, 'first', 'N123GA'),
(3, 'E', FALSE, 'first', 'N123GA'),
(3, 'F', FALSE, 'first', 'N123GA'),
(3, 'G', FALSE, 'first', 'N123GA'),
(3, 'H', TRUE, 'first', 'N123GA'),
-- Business Class (file 4-7)
(4, 'A', TRUE, 'business', 'N123GA'),
(4, 'B', FALSE, 'business', 'N123GA'),
(4, 'C', FALSE, 'business', 'N123GA'),
(4, 'D', FALSE, 'business', 'N123GA'),
(4, 'E', FALSE, 'business', 'N123GA'),
(4, 'F', FALSE, 'business', 'N123GA'),
(4, 'G', FALSE, 'business', 'N123GA'),
(4, 'H', TRUE, 'business', 'N123GA'),
(5, 'A', TRUE, 'business', 'N123GA'),
(5, 'B', FALSE, 'business', 'N123GA'),
(5, 'C', FALSE, 'business', 'N123GA'),
(5, 'D', FALSE, 'business', 'N123GA'),
(5, 'E', FALSE, 'business', 'N123GA'),
(5, 'F', FALSE, 'business', 'N123GA'),
(5, 'G', FALSE, 'business', 'N123GA'),
(5, 'H', TRUE, 'business', 'N123GA'),
(6, 'A', TRUE, 'business', 'N123GA'),
(6, 'B', FALSE, 'business', 'N123GA'),
(6, 'C', FALSE, 'business', 'N123GA'),
(6, 'D', FALSE, 'business', 'N123GA'),
(6, 'E', FALSE, 'business', 'N123GA'),
(6, 'F', FALSE, 'business', 'N123GA'),
(6, 'G', FALSE, 'business', 'N123GA'),
(6, 'H', TRUE, 'business', 'N123GA'),
(7, 'A', TRUE, 'business', 'N123GA'),
(7, 'B', FALSE, 'business', 'N123GA'),
(7, 'C', FALSE, 'business', 'N123GA'),
(7, 'D', FALSE, 'business', 'N123GA'),
(7, 'E', FALSE, 'business', 'N123GA'),
(7, 'F', FALSE, 'business', 'N123GA'),
(7, 'G', FALSE, 'business', 'N123GA'),
(7, 'H', TRUE, 'business', 'N123GA'),
-- Economy Class (file 8-20)
(8, 'A', TRUE, 'economy', 'N123GA'),
(8, 'B', FALSE, 'economy', 'N123GA'),
(8, 'C', FALSE, 'economy', 'N123GA'),
(8, 'D', FALSE, 'economy', 'N123GA'),
(8, 'E', FALSE, 'economy', 'N123GA'),
(8, 'F', FALSE, 'economy', 'N123GA'),
(8, 'G', FALSE, 'economy', 'N123GA'),
(8, 'H', TRUE, 'economy', 'N123GA'),
(9, 'A', TRUE, 'economy', 'N123GA'),
(9, 'B', FALSE, 'economy', 'N123GA'),
(9, 'C', FALSE, 'economy', 'N123GA'),
(9, 'D', FALSE, 'economy', 'N123GA'),
(9, 'E', FALSE, 'economy', 'N123GA'),
(9, 'F', FALSE, 'economy', 'N123GA'),
(9, 'G', FALSE, 'economy', 'N123GA'),
(9, 'H', TRUE, 'economy', 'N123GA'),
(10, 'A', TRUE, 'economy', 'N123GA'),
(10, 'B', FALSE, 'economy', 'N123GA'),
(10, 'C', FALSE, 'economy', 'N123GA'),
(10, 'D', FALSE, 'economy', 'N123GA'),
(10, 'E', FALSE, 'economy', 'N123GA'),
(10, 'F', FALSE, 'economy', 'N123GA'),
(10, 'G', FALSE, 'economy', 'N123GA'),
(10, 'H', TRUE, 'economy', 'N123GA'),
(11, 'A', TRUE, 'economy', 'N123GA'),
(11, 'B', FALSE, 'economy', 'N123GA'),
(11, 'C', FALSE, 'economy', 'N123GA'),
(11, 'D', FALSE, 'economy', 'N123GA'),
(11, 'E', FALSE, 'economy', 'N123GA'),
(11, 'F', FALSE, 'economy', 'N123GA'),
(11, 'G', FALSE, 'economy', 'N123GA'),
(11, 'H', TRUE, 'economy', 'N123GA'),
(12, 'A', TRUE, 'economy', 'N123GA'),
(12, 'B', FALSE, 'economy', 'N123GA'),
(12, 'C', FALSE, 'economy', 'N123GA'),
(12, 'D', FALSE, 'economy', 'N123GA'),
(12, 'E', FALSE, 'economy', 'N123GA'),
(12, 'F', FALSE, 'economy', 'N123GA'),
(12, 'G', FALSE, 'economy', 'N123GA'),
(12, 'H', TRUE, 'economy', 'N123GA'),
(13, 'A', TRUE, 'economy', 'N123GA'),
(13, 'B', FALSE, 'economy', 'N123GA'),
(13, 'C', FALSE, 'economy', 'N123GA'),
(13, 'D', FALSE, 'economy', 'N123GA'),
(13, 'E', FALSE, 'economy', 'N123GA'),
(13, 'F', FALSE, 'economy', 'N123GA'),
(13, 'G', FALSE, 'economy', 'N123GA'),
(13, 'H', TRUE, 'economy', 'N123GA'),
(14, 'A', TRUE, 'economy', 'N123GA'),
(14, 'B', FALSE, 'economy', 'N123GA'),
(14, 'C', FALSE, 'economy', 'N123GA'),
(14, 'D', FALSE, 'economy', 'N123GA'),
(14, 'E', FALSE, 'economy', 'N123GA'),
(14, 'F', FALSE, 'economy', 'N123GA'),
(14, 'G', FALSE, 'economy', 'N123GA'),
(14, 'H', TRUE, 'economy', 'N123GA'),
(15, 'A', TRUE, 'economy', 'N123GA'),
(15, 'B', FALSE, 'economy', 'N123GA'),
(15, 'C', FALSE, 'economy', 'N123GA'),
(15, 'D', FALSE, 'economy', 'N123GA'),
(15, 'E', FALSE, 'economy', 'N123GA'),
(15, 'F', FALSE, 'economy', 'N123GA'),
(15, 'G', FALSE, 'economy', 'N123GA'),
(15, 'H', TRUE, 'economy', 'N123GA'),
(16, 'A', TRUE, 'economy', 'N123GA'),
(16, 'B', FALSE, 'economy', 'N123GA'),
(16, 'C', FALSE, 'economy', 'N123GA'),
(16, 'D', FALSE, 'economy', 'N123GA'),
(16, 'E', FALSE, 'economy', 'N123GA'),
(16, 'F', FALSE, 'economy', 'N123GA'),
(16, 'G', FALSE, 'economy', 'N123GA'),
(16, 'H', TRUE, 'economy', 'N123GA'),
(17, 'A', TRUE, 'economy', 'N123GA'),
(17, 'B', FALSE, 'economy', 'N123GA'),
(17, 'C', FALSE, 'economy', 'N123GA'),
(17, 'D', FALSE, 'economy', 'N123GA'),
(17, 'E', FALSE, 'economy', 'N123GA'),
(17, 'F', FALSE, 'economy', 'N123GA'),
(17, 'G', FALSE, 'economy', 'N123GA'),
(17, 'H', TRUE, 'economy', 'N123GA'),
(18, 'A', TRUE, 'economy', 'N123GA'),
(18, 'B', FALSE, 'economy', 'N123GA'),
(18, 'C', FALSE, 'economy', 'N123GA'),
(18, 'D', FALSE, 'economy', 'N123GA'),
(18, 'E', FALSE, 'economy', 'N123GA'),
(18, 'F', FALSE, 'economy', 'N123GA'),
(18, 'G', FALSE, 'economy', 'N123GA'),
(18, 'H', TRUE, 'economy', 'N123GA'),
(19, 'A', TRUE, 'economy', 'N123GA'),
(19, 'B', FALSE, 'economy', 'N123GA'),
(19, 'C', FALSE, 'economy', 'N123GA'),
(19, 'D', FALSE, 'economy', 'N123GA'),
(19, 'E', FALSE, 'economy', 'N123GA'),
(19, 'F', FALSE, 'economy', 'N123GA'),
(19, 'G', FALSE, 'economy', 'N123GA'),
(19, 'H', TRUE, 'economy', 'N123GA'),
(20, 'A', TRUE, 'economy', 'N123GA'),
(20, 'B', FALSE, 'economy', 'N123GA'),
(20, 'C', FALSE, 'economy', 'N123GA'),
(20, 'D', FALSE, 'economy', 'N123GA'),
(20, 'E', FALSE, 'economy', 'N123GA'),
(20, 'F', FALSE, 'economy', 'N123GA'),
(20, 'G', FALSE, 'economy', 'N123GA'),
(20, 'H', TRUE, 'economy', 'N123GA');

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
(1, 4, 12.00), -- Priority boarding per Air Italia
(2, 1, 50.00), -- Bagaglio da stiva per Euro Wings
(2, 4, 12.00), -- Priority boarding per Euro Wings
(3, 1, 50.00), -- Bagaglio da stiva per Global Air
(3, 2, 20.00); -- Bagaglio a mano extra per Global Air

-- Nessun extra aereo predefinito

-- Inserimento degli extra posti
INSERT INTO "SeatExtra" ("idSeat", "idExtra", "price") VALUES
(1, 3, 30.00); -- Posto con spazio extra (1A)

-- Inserimento extra aeroportuali
INSERT INTO "AirportExtra" ("idAirport", "idExtra", "price") VALUES
(1, 6, 35.00), -- Accesso lounge a Fiumicino
(1, 8, 15.00), -- Fast track a Fiumicino
(2, 6, 35.00), -- Accesso lounge a Malpensa
(2, 8, 15.00), -- Fast track a Malpensa
(5, 6, 35.00), -- Accesso lounge a JFK
(5, 8, 15.00); -- Fast track a JFK

-- Inserimento degli extra volo
INSERT INTO "FlightExtra" ("idFlight", "idExtra", "price") VALUES
(1, 5, 8.00), -- Snack a bordo per volo AI123
(3, 5, 8.00); -- Snack a bordo per volo GA789

-- Inserimento prenotazione per Professor Test
INSERT INTO "Booking" ("bookingDate", "idPassenger") VALUES
(CURRENT_TIMESTAMP, 4);

-- Inserimento biglietti (nota: i numeri ID corrispondono agli ID Flight corretti)
INSERT INTO "Ticket" ("purchaseDate", "ticketClass", "idPassenger", "idFlight", "passengerFirstName", "passengerLastName", "idBooking", "seatSelectionPrice", "isSeatManuallySelected") VALUES
('2023-12-15 10:00:00+01', 'Economy', 1, 1, 'Mario', 'Rossi', NULL, 15.00, TRUE),  -- Posto scelto manualmente
('2023-12-16 12:00:00+01', 'Business', 2, 2, 'Luigi', 'Bianchi', NULL, 0.00, FALSE),  -- Posto automatico
('2023-12-17 16:00:00+00', 'First Class', 3, 3, 'Sophie', 'Martin', NULL, 15.00, TRUE),  -- Posto scelto manualmente
(CURRENT_TIMESTAMP, 'Economy', 4, 1, 'Professor', 'Test', 1, 0.00, FALSE),  -- Posto automatico
(CURRENT_TIMESTAMP, 'Business', 4, 2, 'Professor', 'Test', 1, 15.00, TRUE),  -- Posto scelto manualmente
(CURRENT_TIMESTAMP, 'First Class', 4, 3, 'Professor', 'Test', 1, 0.00, FALSE);  -- Posto automatico

-- Inserimento posti prenotati - solo posto 1A sul volo Air Italia Roma-Milano (AI123)
INSERT INTO "BookedSeat" ("idSeat", "idTicket") VALUES
(1, 1); -- Mario Rossi posto 1A sul volo AI123 (Roma-Milano)

-- Inserimento extra per biglietti
INSERT INTO "TicketExtra" ("idTicket", "idExtra", "price") VALUES
(1, 7, 25.00), -- Assicurazione viaggio per Mario
(2, 7, 25.00), -- Assicurazione viaggio per Luigi
(3, 7, 25.00), -- Assicurazione viaggio per Sophie
(4, 7, 25.00), -- Assicurazione viaggio per Professor Test (biglietto 1)
(5, 7, 25.00), -- Assicurazione viaggio per Professor Test (biglietto 2)
(6, 7, 25.00); -- Assicurazione viaggio per Professor Test (biglietto 3)
