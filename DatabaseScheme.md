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
