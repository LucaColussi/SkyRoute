from flask_sqlalchemy import SQLAlchemy
 
from datetime import datetime

# Creo l'istanza di SQLAlchemy

db = SQLAlchemy()

class City(db.Model):
    __tablename__ = 'City'
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(255), nullable=False)

class Airline(db.Model):
    __tablename__ = 'Airline'
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(255), nullable=False)
    iataCode = db.Column(db.String(3), nullable=False, unique=True)
    icaoCode = db.Column(db.String(4), nullable=False, unique=True)
    country = db.Column(db.String(255), nullable=False)
    email = db.Column(db.String(255), nullable=False)
    passwordHash = db.Column(db.String(255), nullable=False)
    requestStatus = db.Column(db.String(50), nullable=False, default='pending')
    # Relazioni
    extras = db.relationship('Extra', secondary='AirlineExtra', backref='airlines')
    
class Extra(db.Model):
    __tablename__ = 'Extra'
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(255), nullable=False)
    description = db.Column(db.String(500))
    type = db.Column(db.String(50), nullable=False)  # 'airline', 'airplane', 'seat', 'airport', 'flight', 'ticket'
    
class Passenger(db.Model):
    __tablename__ = 'Passenger'
    id = db.Column(db.Integer, primary_key=True)
    firstName = db.Column(db.String(255), nullable=False)
    lastName = db.Column(db.String(255), nullable=False)
    email = db.Column(db.String(255), nullable=False, unique=True)
    passwordHash = db.Column(db.String(255), nullable=False)
    birthDate = db.Column(db.Date, nullable=False)
    # Admin flag to identify admin users
    isAdmin = db.Column(db.Boolean, nullable=False, default=False)
    
class Airplane(db.Model):
    __tablename__ = 'Airplane'
    registration = db.Column(db.String(255), primary_key=True)
    model = db.Column(db.String(255), nullable=False)
    idAirline = db.Column(db.Integer, db.ForeignKey('Airline.id'), nullable=False)
    # Relazioni
    extras = db.relationship('Extra', secondary='AirplaneExtra', backref='airplanes')
    
class AirplaneConfiguration(db.Model):
    __tablename__ = 'AirplaneConfiguration'
    id = db.Column(db.Integer, primary_key=True)
    idAirplane = db.Column(db.String(255), db.ForeignKey('Airplane.registration'), nullable=False)
    totalRows = db.Column(db.Integer, nullable=False)
    seatsPerRow = db.Column(db.Integer, nullable=False)  # Numero di posti per riga (colonne)
    firstClassRows = db.Column(db.Integer, nullable=False, default=0)  # Numero di righe per la first class
    businessClassRows = db.Column(db.Integer, nullable=False, default=0)  # Numero di righe per la business class
    economyClassRows = db.Column(db.Integer, nullable=False, default=0)  # Numero di righe per l'economy class
    firstClassPrice = db.Column(db.Numeric(10, 2), nullable=False, default=0)  # Prezzo base per first class
    businessClassPrice = db.Column(db.Numeric(10, 2), nullable=False, default=0)  # Prezzo base per business class
    economyClassPrice = db.Column(db.Numeric(10, 2), nullable=False, default=0)  # Prezzo base per economy class
    # Relazione con l'aereo
    airplane = db.relationship('Airplane', backref=db.backref('configuration', uselist=False))

class Seat(db.Model):
    __tablename__ = 'Seat'
    id = db.Column(db.Integer, primary_key=True)
    rowNumber = db.Column(db.Integer, nullable=False)
    seatLetter = db.Column(db.String(1), nullable=False)
    hasMoreSpace = db.Column(db.Boolean, nullable=False)
    seatClass = db.Column(db.String(15), nullable=False, default='economy')  # Valori: 'economy', 'business', 'first'
    idAirplane = db.Column(db.String(255), db.ForeignKey('Airplane.registration'), nullable=False)
    # Relazioni
    extras = db.relationship('Extra', secondary='SeatExtra', backref='seats')
    
class Airport(db.Model):
    __tablename__ = 'Airport'
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(255), nullable=False)
    idCity = db.Column(db.Integer, db.ForeignKey('City.id'), nullable=False)
    # Relazioni
    extras = db.relationship('Extra', secondary='AirportExtra', backref='airports')
    
class Route(db.Model):
    __tablename__ = 'Route'
    id = db.Column(db.Integer, primary_key=True)
    departureCity = db.Column(db.Integer, db.ForeignKey('City.id'), nullable=False)
    arrivalCity = db.Column(db.Integer, db.ForeignKey('City.id'), nullable=False)
    
class Flight(db.Model):
    __tablename__ = 'Flight'
    id = db.Column(db.Integer, primary_key=True)
    flightCode = db.Column(db.String(255), nullable=False, index=True)
    departureRealTime = db.Column(db.DateTime, nullable=False)
    arrivalRealTime = db.Column(db.DateTime, nullable=False)
    departureTime = db.Column(db.DateTime)
    arrivalTime = db.Column(db.DateTime)
    idRoute = db.Column(db.Integer, db.ForeignKey('Route.id'), nullable=False)
    idAirplane = db.Column(db.String(255), db.ForeignKey('Airplane.registration'), nullable=False)
    economyPrice = db.Column(db.Numeric(10, 2))
    firstClassPrice = db.Column(db.Numeric(10, 2))
    businessPrice = db.Column(db.Numeric(10, 2))
    # Relazioni
    extras = db.relationship('Extra', secondary='FlightExtra', backref='flights')

class AirlineExtra(db.Model):
    __tablename__ = 'AirlineExtra'
    id = db.Column(db.Integer, primary_key=True)
    idAirline = db.Column(db.Integer, db.ForeignKey('Airline.id'), nullable=False)
    idExtra = db.Column(db.Integer, db.ForeignKey('Extra.id'), nullable=False)
    price = db.Column(db.Numeric(10, 2))

class AirplaneExtra(db.Model):
    __tablename__ = 'AirplaneExtra'
    id = db.Column(db.Integer, primary_key=True)
    idAirplane = db.Column(db.String(255), db.ForeignKey('Airplane.registration'), nullable=False)
    idExtra = db.Column(db.Integer, db.ForeignKey('Extra.id'), nullable=False)
    price = db.Column(db.Numeric(10, 2))

class SeatExtra(db.Model):
    __tablename__ = 'SeatExtra'
    id = db.Column(db.Integer, primary_key=True)
    idSeat = db.Column(db.Integer, db.ForeignKey('Seat.id'), nullable=False)
    idExtra = db.Column(db.Integer, db.ForeignKey('Extra.id'), nullable=False)
    price = db.Column(db.Numeric(10, 2))

class AirportExtra(db.Model):
    __tablename__ = 'AirportExtra'
    id = db.Column(db.Integer, primary_key=True)
    idAirport = db.Column(db.Integer, db.ForeignKey('Airport.id'), nullable=False)
    idExtra = db.Column(db.Integer, db.ForeignKey('Extra.id'), nullable=False)
    price = db.Column(db.Numeric(10, 2))
    
class AirlineRoute(db.Model):
    __tablename__ = 'AirlineRoute'
    id = db.Column(db.Integer, primary_key=True)
    idAirline = db.Column(db.Integer, db.ForeignKey('Airline.id'), nullable=False)
    idRoute = db.Column(db.Integer, db.ForeignKey('Route.id'), nullable=False)  
    
class FlightExtra(db.Model):
    __tablename__ = 'FlightExtra'
    id = db.Column(db.Integer, primary_key=True)
    idFlight = db.Column(db.Integer, db.ForeignKey('Flight.id'), nullable=False)
    idExtra = db.Column(db.Integer, db.ForeignKey('Extra.id'), nullable=False)
    price = db.Column(db.Numeric(10, 2))

class Booking(db.Model):
    __tablename__ = 'Booking'
    id = db.Column(db.Integer, primary_key=True)
    bookingDate = db.Column(db.DateTime, nullable=False, default=datetime.utcnow)
    idPassenger = db.Column(db.Integer, db.ForeignKey('Passenger.id'), nullable=False)
    # Relationship with tickets
    tickets = db.relationship('Ticket', backref='booking', lazy=True)

class Ticket(db.Model):
    __tablename__ = 'Ticket'
    id = db.Column(db.Integer, primary_key=True)
    purchaseDate = db.Column(db.DateTime, nullable=False)
    ticketClass = db.Column(db.String(50), nullable=False)
    idPassenger = db.Column(db.Integer, db.ForeignKey('Passenger.id'), nullable=False)  # Chi ha acquistato
    idFlight = db.Column(db.Integer, db.ForeignKey('Flight.id'), nullable=False)
    idBooking = db.Column(db.Integer, db.ForeignKey('Booking.id'))
    passengerFirstName = db.Column(db.String(255), nullable=False)  # Nome del passeggero che viaggia
    passengerLastName = db.Column(db.String(255), nullable=False)   # Cognome del passeggero che viaggia
    seatSelectionPrice = db.Column(db.Numeric(10, 2), default=0.00)  # Prezzo per la selezione manuale del posto
    isSeatManuallySelected = db.Column(db.Boolean, default=False)  # Flag per indicare se il posto è stato scelto manualmente
    # Relazioni
    extras = db.relationship('Extra', secondary='TicketExtra', backref='tickets')
    
class BookedSeat(db.Model):
    __tablename__ = 'BookedSeat'
    id = db.Column(db.Integer, primary_key=True)
    idSeat = db.Column(db.Integer, db.ForeignKey('Seat.id'), nullable=False)
    idTicket = db.Column(db.Integer, db.ForeignKey('Ticket.id'), nullable=False)
    
class TicketExtra(db.Model):
    __tablename__ = 'TicketExtra'
    id = db.Column(db.Integer, primary_key=True)
    idTicket = db.Column(db.Integer, db.ForeignKey('Ticket.id'), nullable=False)
    idExtra = db.Column(db.Integer, db.ForeignKey('Extra.id'), nullable=False)
    price = db.Column(db.Numeric(10, 2))
    
