-- Popola il database con dati iniziali.
-- Richiede che lo schema sia già stato creato dal layer applicativo.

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
('Fast track sicurezza', 'Corsia rapida ai controlli di sicurezza', 'airport'),
('Selezione posto manuale', 'Costo per la scelta manuale del posto', 'airline');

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
INSERT INTO "AirplaneConfiguration" ("idAirplane", "totalRows", "seatsPerRow", "firstClassRows", "businessClassRows", "economyClassRows") VALUES
('EI-DUA', 10, 6, 1, 2, 7),
('D-ABYZ', 12, 6, 2, 2, 8),
('N123GA', 20, 8, 3, 4, 13);

-- Inserimento posti a sedere (senza attributo hasMoreSpace)
DO $$
DECLARE
    letters6 CHAR(1)[] := ARRAY['A','B','C','D','E','F'];
    letters8 CHAR(1)[] := ARRAY['A','B','C','D','E','F','G','H'];
    r INT;
    l CHAR(1);
BEGIN
    -- EI-DUA (Boeing 737-800) - 10 file, 6 posti per fila
    FOR r IN 1..10 LOOP
        FOREACH l IN ARRAY letters6 LOOP
            INSERT INTO "Seat" ("rowNumber", "seatLetter", "seatClass", "idAirplane")
            VALUES (
                r,
                l,
                CASE WHEN r = 1 THEN 'first'
                     WHEN r <= 3 THEN 'business'
                     ELSE 'economy' END,
                'EI-DUA'
            );
        END LOOP;
    END LOOP;

    -- D-ABYZ (Airbus A320) - 12 file, 6 posti per fila
    FOR r IN 1..12 LOOP
        FOREACH l IN ARRAY letters6 LOOP
            INSERT INTO "Seat" ("rowNumber", "seatLetter", "seatClass", "idAirplane")
            VALUES (
                r,
                l,
                CASE WHEN r <= 2 THEN 'first'
                     WHEN r <= 4 THEN 'business'
                     ELSE 'economy' END,
                'D-ABYZ'
            );
        END LOOP;
    END LOOP;

    -- N123GA (Boeing 787 Dreamliner) - 20 file, 8 posti per fila
    FOR r IN 1..20 LOOP
        FOREACH l IN ARRAY letters8 LOOP
            INSERT INTO "Seat" ("rowNumber", "seatLetter", "seatClass", "idAirplane")
            VALUES (
                r,
                l,
                CASE WHEN r <= 3 THEN 'first'
                     WHEN r <= 7 THEN 'business'
                     ELSE 'economy' END,
                'N123GA'
            );
        END LOOP;
    END LOOP;
END $$;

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
(3, 2, 20.00), -- Bagaglio a mano extra per Global Air
-- Prezzo selezione posto manuale per tutte le compagnie (default 15€)
(1, (SELECT id FROM "Extra" WHERE name = 'Selezione posto manuale'), 12.00), -- Air Italia
(2, (SELECT id FROM "Extra" WHERE name = 'Selezione posto manuale'), 10.00), -- Euro Wings
(3, (SELECT id FROM "Extra" WHERE name = 'Selezione posto manuale'), 15.00); -- Global Air

-- Nessun extra aereo predefinito

-- Rimosso: pricing per posto gestito da Airline/Flight/Airport extras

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
