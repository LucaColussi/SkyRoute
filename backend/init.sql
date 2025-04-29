-- Tabella City
CREATE TABLE City (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL
);

-- Tabella Airline
CREATE TABLE Airline (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    iataCode VARCHAR(3) NOT NULL UNIQUE,
    icaoCode VARCHAR(4) NOT NULL UNIQUE,
    country VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL,
    passwordHash VARCHAR(255) NOT NULL
);

-- Tabella Extra
CREATE TABLE Extra (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    description VARCHAR(500),
    price DECIMAL(10, 2) NOT NULL CHECK (price >= 0)
);

-- Tabella Passenger
CREATE TABLE Passenger (
    id SERIAL PRIMARY KEY,
    firstName VARCHAR(255) NOT NULL,
    lastName VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    passwordHash VARCHAR(255) NOT NULL,
    birthDate DATE NOT NULL
);

-- Tabella Airplane
CREATE TABLE Airplane (
    registration VARCHAR(255) PRIMARY KEY,
    model VARCHAR(255) NOT NULL,
    hasWifi BOOLEAN NOT NULL,
    idAirline INT NOT NULL,
    FOREIGN KEY (idAirline) REFERENCES Airline(id)
);

-- Tabella Seat
CREATE TABLE Seat (
    id SERIAL PRIMARY KEY,
    rowNumber INT NOT NULL,
    seatLetter CHAR(1) NOT NULL,
    hasMoreSpace BOOLEAN NOT NULL,
    airplaneId VARCHAR(255) NOT NULL,
    FOREIGN KEY (airplaneId) REFERENCES Airplane(registration),
    UNIQUE (airplaneId, rowNumber, seatLetter)
);

-- Tabella Airport
CREATE TABLE Airport (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    idCity INT NOT NULL,
    FOREIGN KEY (idCity) REFERENCES City(id)
);

-- Tabella Route
CREATE TABLE Route (
    id SERIAL PRIMARY KEY,
    departureCity INT NOT NULL,
    arrivalCity INT NOT NULL,
    FOREIGN KEY (departureCity) REFERENCES City(id),
    FOREIGN KEY (arrivalCity) REFERENCES City(id),
    CHECK (departureCity != arrivalCity)
);

-- Tabella Flight
CREATE TABLE Flight (
    flightCode VARCHAR(255) PRIMARY KEY,
    departureRealTime TIMESTAMP WITH TIME ZONE NOT NULL,
    arrivalRealTime TIMESTAMP WITH TIME ZONE NOT NULL,
    departureTime TIMESTAMP WITH TIME ZONE,
    arrivalTime TIMESTAMP WITH TIME ZONE,
    idRoute INT NOT NULL,
    idAirplane VARCHAR(255) NOT NULL,
    economyPrice DECIMAL(10, 2) CHECK (economyPrice IS NULL OR economyPrice >= 0),
    firstClassPrice DECIMAL(10, 2) CHECK (firstClassPrice IS NULL OR firstClassPrice >= 0),
    businessPrice DECIMAL(10, 2) CHECK (businessPrice IS NULL OR businessPrice >= 0),
    FOREIGN KEY (idRoute) REFERENCES Route(id),
    FOREIGN KEY (idAirplane) REFERENCES Airplane(registration),
    CHECK (arrivalRealTime >= departureRealTime),
    CHECK (arrivalTime IS NULL OR departureTime IS NULL OR arrivalTime >= departureTime)
);

-- Tabella AirportExtra
CREATE TABLE AirportExtra (
    id SERIAL PRIMARY KEY,
    idAirport INT NOT NULL,
    idExtra INT NOT NULL,
    FOREIGN KEY (idAirport) REFERENCES Airport(id),
    FOREIGN KEY (idExtra) REFERENCES Extra(id),
    UNIQUE (idAirport, idExtra)
);

-- Tabella AirlineRoute
CREATE TABLE AirlineRoute (
    id SERIAL PRIMARY KEY,
    idAirline INT NOT NULL,
    idRoute INT NOT NULL,
    FOREIGN KEY (idAirline) REFERENCES Airline(id),
    FOREIGN KEY (idRoute) REFERENCES Route(id),
    UNIQUE (idAirline, idRoute)
);

-- Tabella FlightExtra
CREATE TABLE FlightExtra (
    id SERIAL PRIMARY KEY,
    idFlight VARCHAR(255) NOT NULL,
    idExtra INT NOT NULL,
    FOREIGN KEY (idFlight) REFERENCES Flight(flightCode),
    FOREIGN KEY (idExtra) REFERENCES Extra(id),
    UNIQUE (idFlight, idExtra)
);

-- Tabella Ticket
CREATE TABLE Ticket (
    id SERIAL PRIMARY KEY,
    purchaseDate TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ticketClass VARCHAR(50) NOT NULL CHECK (ticketClass IN ('Economy', 'First Class', 'Business')), -- Usando VARCHAR con CHECK IN
    idPassenger INT NOT NULL,
    idFlight VARCHAR(255) NOT NULL,
    FOREIGN KEY (idPassenger) REFERENCES Passenger(id),
    FOREIGN KEY (idFlight) REFERENCES Flight(flightCode)
);

-- Tabella BookedSeat
CREATE TABLE BookedSeat (
    id SERIAL PRIMARY KEY,
    idSeat INT NOT NULL,
    idTicket INT NOT NULL,
    FOREIGN KEY (idSeat) REFERENCES Seat(id),
    FOREIGN KEY (idTicket) REFERENCES Ticket(id),
    UNIQUE (idTicket, idSeat)
);

-- Tabella TicketExtra
CREATE TABLE TicketExtra (
    id SERIAL PRIMARY KEY,
    idTicket INT NOT NULL,
    idExtra INT NOT NULL,
    FOREIGN KEY (idTicket) REFERENCES Ticket(id),
    FOREIGN KEY (idExtra) REFERENCES Extra(id),
    UNIQUE (idTicket, idExtra)
);


-- Inserimento città
INSERT INTO City (name) VALUES 
('Roma'), ('Milano'), ('Parigi'), ('Londra'), ('New York'), ('Tokyo');

-- Inserimento compagnie aeree (passwordHash è bcrypt di "password123")
INSERT INTO Airline (name, iataCode, icaoCode, country, email, passwordHash) VALUES
('Air Italia', 'AI', 'AIT', 'Italia', 'info@airitalia.com', '$2a$12$5zgMV3z1uZ5OINUpj0v8Ue9tWuY1Xe3nJZ9tT8X6vJGdKjLWY6X6O'),
('Euro Wings', 'EW', 'EWG', 'Germania', 'contact@euro-wings.com', '$2a$12$5zgMV3z1uZ5OINUpj0v8Ue9tWuY1Xe3nJZ9tT8X6vJGdKjLWY6X6O'),
('Global Air', 'GA', 'GAL', 'USA', 'support@globalair.com', '$2a$12$5zgMV3z1uZ5OINUpj0v8Ue9tWuY1Xe3nJZ9tT8X6vJGdKjLWY6X6O');

-- Inserimento extra
INSERT INTO Extra (name, description, price) VALUES
('Bagaglio aggiuntivo', 'Bagaglio da stiva aggiuntivo (23kg)', 50.00),
('Posto preferenziale', 'Posto con spazio extra per le gambe', 30.00),
('WiFi a bordo', 'Accesso WiFi durante il volo', 10.00),
('Assicurazione viaggio', 'Copertura assicurativa per il volo', 25.00);

-- Inserimento passeggeri (passwordHash è bcrypt di "password123")
INSERT INTO Passenger (firstName, lastName, email, passwordHash, birthDate) VALUES
('Mario', 'Rossi', 'mario.rossi@email.com', '$2a$12$5zgMV3z1uZ5OINUpj0v8Ue9tWuY1Xe3nJZ9tT8X6vJGdKjLWY6X6O', '1985-06-15'),
('Luigi', 'Bianchi', 'luigi.bianchi@email.com', '$2a$12$5zgMV3z1uZ5OINUpj0v8Ue9tWuY1Xe3nJZ9tT8X6vJGdKjLWY6X6O', '1990-03-22'),
('Sophie', 'Martin', 'sophie.martin@email.com', '$2a$12$5zgMV3z1uZ5OINUpj0v8Ue9tWuY1Xe3nJZ9tT8X6vJGdKjLWY6X6O', '1988-11-05');

-- Inserimento aerei
INSERT INTO Airplane (registration, model, hasWifi, idAirline) VALUES
('EI-DUA', 'Boeing 737-800', TRUE, 1),
('D-ABYZ', 'Airbus A320', TRUE, 2),
('N123GA', 'Boeing 787 Dreamliner', TRUE, 3);

-- Inserimento posti a sedere (per ogni aereo)
-- Aereo EI-DUA (Boeing 737-800)
INSERT INTO Seat (rowNumber, seatLetter, hasMoreSpace, airplaneId) VALUES
(1, 'A', TRUE, 'EI-DUA'), (1, 'B', FALSE, 'EI-DUA'), (1, 'C', FALSE, 'EI-DUA'),
(2, 'A', FALSE, 'EI-DUA'), (2, 'B', FALSE, 'EI-DUA'), (2, 'C', FALSE, 'EI-DUA');

-- Aereo D-ABYZ (Airbus A320)
INSERT INTO Seat (rowNumber, seatLetter, hasMoreSpace, airplaneId) VALUES
(1, 'A', TRUE, 'D-ABYZ'), (1, 'B', FALSE, 'D-ABYZ'), (1, 'C', FALSE, 'D-ABYZ'),
(2, 'A', FALSE, 'D-ABYZ'), (2, 'B', FALSE, 'D-ABYZ'), (2, 'C', FALSE, 'D-ABYZ');

-- Aereo N123GA (Boeing 787)
INSERT INTO Seat (rowNumber, seatLetter, hasMoreSpace, airplaneId) VALUES
(1, 'A', TRUE, 'N123GA'), (1, 'B', TRUE, 'N123GA'), (1, 'C', TRUE, 'N123GA'),
(2, 'A', FALSE, 'N123GA'), (2, 'B', FALSE, 'N123GA'), (2, 'C', FALSE, 'N123GA');

-- Inserimento aeroporti
INSERT INTO Airport (name, idCity) VALUES
('Fiumicino', 1), ('Malpensa', 2), ('Charles de Gaulle', 3), 
('Heathrow', 4), ('JFK', 5), ('Narita', 6);

-- Inserimento rotte
INSERT INTO Route (departureCity, arrivalCity) VALUES
(1, 2), -- Roma -> Milano
(2, 3), -- Milano -> Parigi
(3, 4), -- Parigi -> Londra
(4, 5), -- Londra -> New York
(5, 6), -- New York -> Tokyo
(1, 5); -- Roma -> New York

-- Inserimento associazioni compagnia-rotta
INSERT INTO AirlineRoute (idAirline, idRoute) VALUES
(1, 1), (1, 6), -- Air Italia vola su Roma-Milano e Roma-New York
(2, 2), (2, 3), -- Euro Wings vola su Milano-Parigi e Parigi-Londra
(3, 4), (3, 5); -- Global Air vola su Londra-New York e New York-Tokyo

-- Inserimento voli (date future)
INSERT INTO Flight (flightCode, departureRealTime, arrivalRealTime, idRoute, idAirplane, economyPrice, businessPrice, firstClassPrice) VALUES
('AI123', '2023-12-15 08:00:00+01', '2023-12-15 09:15:00+01', 1, 'EI-DUA', 99.99, 199.99, 299.99),
('EW456', '2023-12-16 10:30:00+01', '2023-12-16 12:00:00+01', 2, 'D-ABYZ', 129.99, 229.99, 329.99),
('GA789', '2023-12-17 14:00:00+00', '2023-12-17 20:00:00-05', 4, 'N123GA', 499.99, 799.99, 1299.99),
('AI789', '2023-12-18 11:00:00+01', '2023-12-18 17:30:00-05', 6, 'EI-DUA', 399.99, 699.99, 999.99);

-- Inserimento extra aeroportuali
INSERT INTO AirportExtra (idAirport, idExtra) VALUES
(1, 1), (1, 4), -- Fiumicino: bagaglio aggiuntivo e assicurazione
(2, 1), (2, 3), -- Malpensa: bagaglio aggiuntivo e WiFi
(5, 1), (5, 2), (5, 4); -- JFK: bagaglio, posto preferenziale e assicurazione

-- Inserimento extra volo
INSERT INTO FlightExtra (idFlight, idExtra) VALUES
('AI123', 2), ('AI123', 3), -- Posto preferenziale e WiFi per AI123
('GA789', 1), ('GA789', 2), ('GA789', 3); -- Tutti gli extra per GA789

-- Inserimento biglietti
INSERT INTO Ticket (ticketClass, idPassenger, idFlight) VALUES
('Economy', 1, 'AI123'),
('Business', 2, 'EW456'),
('First Class', 3, 'GA789');

-- Inserimento posti prenotati
INSERT INTO BookedSeat (idSeat, idTicket) VALUES
(1, 1), -- Mario Rossi sul posto 1A (EI-DUA)
(7, 2), -- Luigi Bianchi sul posto 1A (D-ABYZ)
(13, 3); -- Sophie Martin sul posto 1A (N123GA)

-- Inserimento extra per biglietti
INSERT INTO TicketExtra (idTicket, idExtra) VALUES
(1, 1), -- Mario ha aggiunto bagaglio
(3, 1), (3, 4); -- Sophie ha aggiunto bagaglio e assicurazione