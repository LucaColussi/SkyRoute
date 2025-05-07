from flask_sqlalchemy import SQLAlchemy
from sqlalchemy import text
import os
import bcrypt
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
    
class Extra(db.Model):
    __tablename__ = 'Extra'
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(255), nullable=False)
    description = db.Column(db.String(500))
    price = db.Column(db.Numeric(10, 2), nullable=False)
    
class Passenger(db.Model):
    __tablename__ = 'Passenger'
    id = db.Column(db.Integer, primary_key=True)
    firstName = db.Column(db.String(255), nullable=False)
    lastName = db.Column(db.String(255), nullable=False)
    email = db.Column(db.String(255), nullable=False, unique=True)
    passwordHash = db.Column(db.String(255), nullable=False)
    birthDate = db.Column(db.Date, nullable=False)
    
class Airplane(db.Model):
    __tablename__ = 'Airplane'
    registration = db.Column(db.String(255), primary_key=True)
    model = db.Column(db.String(255), nullable=False)
    hasWifi = db.Column(db.Boolean, nullable=False)
    idAirline = db.Column(db.Integer, db.ForeignKey('Airline.id'), nullable=False)
    
class Seat(db.Model):
    __tablename__ = 'Seat'
    id = db.Column(db.Integer, primary_key=True)
    rowNumber = db.Column(db.Integer, nullable=False)
    seatLetter = db.Column(db.String(1), nullable=False)
    hasMoreSpace = db.Column(db.Boolean, nullable=False)
    idAirplane = db.Column(db.String(255), db.ForeignKey('Airplane.registration'), nullable=False)
    
class Airport(db.Model):
    __tablename__ = 'Airport'
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(255), nullable=False)
    idCity = db.Column(db.Integer, db.ForeignKey('City.id'), nullable=False)
    
class Route(db.Model):
    __tablename__ = 'Route'
    id = db.Column(db.Integer, primary_key=True)
    departureCity = db.Column(db.Integer, db.ForeignKey('City.id'), nullable=False)
    arrivalCity = db.Column(db.Integer, db.ForeignKey('City.id'), nullable=False)
    
class Flight(db.Model):
    __tablename__ = 'Flight'
    flightCode = db.Column(db.String(255), primary_key=True)
    departureRealTime = db.Column(db.DateTime, nullable=False)
    arrivalRealTime = db.Column(db.DateTime, nullable=False)
    departureTime = db.Column(db.DateTime)
    arrivalTime = db.Column(db.DateTime)
    idRoute = db.Column(db.Integer, db.ForeignKey('Route.id'), nullable=False)
    idAirplane = db.Column(db.String(255), db.ForeignKey('Airplane.registration'), nullable=False)
    economyPrice = db.Column(db.Numeric(10, 2))
    firstClassPrice = db.Column(db.Numeric(10, 2))
    businessPrice = db.Column(db.Numeric(10, 2))

class AirportExtra(db.Model):
    __tablename__ = 'AirportExtra'
    id = db.Column(db.Integer, primary_key=True)
    idAirport = db.Column(db.Integer, db.ForeignKey('Airport.id'), nullable=False)
    idExtra = db.Column(db.Integer, db.ForeignKey('Extra.id'), nullable=False)
    
class AirlineRoute(db.Model):
    __tablename__ = 'AirlineRoute'
    id = db.Column(db.Integer, primary_key=True)
    idAirline = db.Column(db.Integer, db.ForeignKey('Airline.id'), nullable=False)
    idRoute = db.Column(db.Integer, db.ForeignKey('Route.id'), nullable=False)  
    
class FlightExtra(db.Model):
    __tablename__ = 'FlightExtra'
    id = db.Column(db.Integer, primary_key=True)
    idFlight = db.Column(db.String(255), db.ForeignKey('Flight.flightCode'), nullable=False)
    idExtra = db.Column(db.Integer, db.ForeignKey('Extra.id'), nullable=False)
    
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
    idPassenger = db.Column(db.Integer, db.ForeignKey('Passenger.id'), nullable=False)
    idFlight = db.Column(db.String(255), db.ForeignKey('Flight.flightCode'), nullable=False)
    idBooking = db.Column(db.Integer, db.ForeignKey('Booking.id'))
    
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
    
    


def init_db(app):
    with app.app_context():
        db.create_all()
        db.session.commit()

def is_db_populated():
    # Verifica se ci sono già dati nelle tabelle principali
    return bool(City.query.first() and 
                Airline.query.first() and 
                Extra.query.first() and 
                Passenger.query.first())

def populate_db(app):
    with app.app_context():
        # Verifica se il database è già popolato
        if is_db_populated():
            print("Il database è già popolato, salto l'inserimento dei dati.")
            return

        city1 = City(name="Roma")
        city2 = City(name="Milano")
        city3 = City(name="Parigi")
        city4 = City(name="Londra")
        city5 = City(name="New York")
        city6 = City(name="Tokyo")
        
        db.session.add(city1)
        db.session.add(city2)
        db.session.add(city3)
        db.session.add(city4)
        db.session.add(city5)
        db.session.add(city6)
        db.session.commit()
        
        # Utilizzo bcrypt per generare hash delle password
        salt = bcrypt.gensalt()
        airline1 = Airline(
            name="Air Italia", 
            iataCode="AI", 
            icaoCode="AIT", 
            country="Italia", 
            email="info@airitalia.com", 
            passwordHash=bcrypt.hashpw("password1".encode('utf-8'), salt).decode('utf-8')
        )
        airline2 = Airline(
            name="Euro Wings", 
            iataCode="EW", 
            icaoCode="EWG", 
            country="Germania", 
            email="contact@euro-wings.com", 
            passwordHash=bcrypt.hashpw("password2".encode('utf-8'), salt).decode('utf-8')
        )
        airline3 = Airline(
            name="Global Air", 
            iataCode="GA", 
            icaoCode="GAL", 
            country="USA", 
            email="support@globalair.com", 
            passwordHash=bcrypt.hashpw("password3".encode('utf-8'), salt).decode('utf-8')
        )
        
        db.session.add(airline1)
        db.session.add(airline2)
        db.session.add(airline3)
        db.session.commit()
        
        extra1 = Extra(name="Bagaglio aggiuntivo", description="Bagaglio da stiva aggiuntivo (23kg)", price=50.00)
        extra2 = Extra(name="Posto preferenziale", description="Posto con spazio extra per le gambe", price=30.00)
        extra3 = Extra(name="WiFi a bordo", description="Accesso WiFi durante il volo", price=10.00)
        extra4 = Extra(name="Assicurazione viaggio", description="Copertura assicurativa per il volo", price=25.00)
        
        db.session.add(extra1)
        db.session.add(extra2)
        db.session.add(extra3)
        db.session.add(extra4)
        db.session.commit()
        
        passenger1 = Passenger(
            firstName="Mario", 
            lastName="Rossi", 
            email="mario.rossi@email.com", 
            passwordHash=bcrypt.hashpw("password1".encode('utf-8'), salt).decode('utf-8'), 
            birthDate="1985-06-15"
        )
        passenger2 = Passenger(
            firstName="Luigi", 
            lastName="Bianchi", 
            email="luigi.bianchi@email.com", 
            passwordHash=bcrypt.hashpw("password2".encode('utf-8'), salt).decode('utf-8'), 
            birthDate="1990-03-22"
        )
        passenger3 = Passenger(
            firstName="Sophie", 
            lastName="Martin", 
            email="sophie.martin@email.com", 
            passwordHash=bcrypt.hashpw("password3".encode('utf-8'), salt).decode('utf-8'), 
            birthDate="1988-11-05"
        )
        
        #test
        prof = Passenger(
            firstName="Professor",
            lastName="Test",
            email="test@gmail.com",
            passwordHash=bcrypt.hashpw("test".encode('utf-8'), salt).decode('utf-8'),     
            birthDate="1975-01-01"
        )
        
        db.session.add(passenger1)
        db.session.add(passenger2)
        db.session.add(passenger3)
        db.session.add(prof)
        db.session.commit()
        
        airplane1 = Airplane(registration="EI-DUA", model="Boeing 737-800", hasWifi=True, idAirline=1)
        airplane2 = Airplane(registration="D-ABYZ", model="Airbus A320", hasWifi=True, idAirline=2)
        airplane3 = Airplane(registration="N123GA", model="Boeing 787 Dreamliner", hasWifi=True, idAirline=3)
        
        db.session.add(airplane1)
        db.session.add(airplane2)
        db.session.add(airplane3)
        db.session.commit()
        
        seat1 = Seat(rowNumber=1, seatLetter="A", hasMoreSpace=True, idAirplane="EI-DUA")
        seat2 = Seat(rowNumber=1, seatLetter="B", hasMoreSpace=False, idAirplane="EI-DUA")
        seat3 = Seat(rowNumber=1, seatLetter="C", hasMoreSpace=False, idAirplane="EI-DUA")
        
        seat4 = Seat(rowNumber=2, seatLetter="A", hasMoreSpace=False, idAirplane="EI-DUA")
        seat5 = Seat(rowNumber=2, seatLetter="B", hasMoreSpace=False, idAirplane="EI-DUA")
        seat6 = Seat(rowNumber=2, seatLetter="C", hasMoreSpace=False, idAirplane="EI-DUA")
        
        db.session.add(seat1)
        db.session.add(seat2)
        db.session.add(seat3)
        db.session.add(seat4)
        db.session.add(seat5)
        db.session.add(seat6)
        db.session.commit()
        
        airport1 = Airport(name="Fiumicino", idCity=1)
        airport2 = Airport(name="Malpensa", idCity=2)
        airport3 = Airport(name="Charles de Gaulle", idCity=3)
        airport4 = Airport(name="Heathrow", idCity=4)
        airport5 = Airport(name="JFK", idCity=5)
        airport6 = Airport(name="Narita", idCity=6)
        
        db.session.add(airport1)
        db.session.add(airport2)
        db.session.add(airport3)
        db.session.add(airport4)
        db.session.add(airport5)        
        db.session.add(airport6)
        db.session.commit()
        
        # Route - decommentate perché vengono usate nelle AirlineRoute più avanti
        route1 = Route(departureCity=1, arrivalCity=2)
        route2 = Route(departureCity=2, arrivalCity=3)
        route3 = Route(departureCity=3, arrivalCity=4)
        route4 = Route(departureCity=4, arrivalCity=5)
        route5 = Route(departureCity=5, arrivalCity=6)
        route6 = Route(departureCity=1, arrivalCity=5)
        
        db.session.add(route1)
        db.session.add(route2)
        db.session.add(route3)
        db.session.add(route4)
        db.session.add(route5)
        db.session.add(route6)
        db.session.commit()
        
        airlineRoute1 = AirlineRoute(idAirline=1, idRoute=1)
        airlineRoute2 = AirlineRoute(idAirline=1, idRoute=6)
        airlineRoute3 = AirlineRoute(idAirline=2, idRoute=2)
        airlineRoute4 = AirlineRoute(idAirline=2, idRoute=3)
        airlineRoute5 = AirlineRoute(idAirline=3, idRoute=4)
        airlineRoute6 = AirlineRoute(idAirline=3, idRoute=5)
        
        db.session.add(airlineRoute1)
        db.session.add(airlineRoute2)
        db.session.add(airlineRoute3)
        db.session.add(airlineRoute4)
        db.session.add(airlineRoute5)
        db.session.add(airlineRoute6)
        db.session.commit()
        
        flight1 = Flight(flightCode="AI123", departureRealTime="2023-12-15 08:00:00+01", arrivalRealTime="2023-12-15 09:15:00+01", idRoute=1, idAirplane="EI-DUA", economyPrice=99.99, firstClassPrice=199.99, businessPrice=299.99)    
        flight2 = Flight(flightCode="EW456", departureRealTime="2023-12-16 10:30:00+01", arrivalRealTime="2023-12-16 12:00:00+01", idRoute=2, idAirplane="D-ABYZ", economyPrice=129.99, firstClassPrice=229.99, businessPrice=329.99)
        flight3 = Flight(flightCode="GA789", departureRealTime="2023-12-17 14:00:00+00", arrivalRealTime="2023-12-17 20:00:00-05", idRoute=4, idAirplane="N123GA", economyPrice=499.99, firstClassPrice=799.99, businessPrice=1299.99)
        flight4 = Flight(flightCode="AI789", departureRealTime="2023-12-18 11:00:00+01", arrivalRealTime="2023-12-18 17:30:00-05", idRoute=6, idAirplane="EI-DUA", economyPrice=399.99, firstClassPrice=699.99, businessPrice=999.99)
        
        db.session.add(flight1)
        db.session.add(flight2)
        db.session.add(flight3)
        db.session.add(flight4)
        db.session.commit()
        
        airportExtra1 = AirportExtra(idAirport=1, idExtra=1)
        airportExtra2 = AirportExtra(idAirport=1, idExtra=4)    
        airportExtra3 = AirportExtra(idAirport=2, idExtra=1)
        airportExtra4 = AirportExtra(idAirport=2, idExtra=3)
        airportExtra5 = AirportExtra(idAirport=5, idExtra=1)
        airportExtra6 = AirportExtra(idAirport=5, idExtra=2)
        airportExtra7 = AirportExtra(idAirport=5, idExtra=4)    
        
        db.session.add(airportExtra1)
        db.session.add(airportExtra2)
        db.session.add(airportExtra3)
        db.session.add(airportExtra4)
        db.session.add(airportExtra5)
        db.session.add(airportExtra6)
        db.session.add(airportExtra7)
        db.session.commit() 
        
        flightExtra1 = FlightExtra(idFlight="AI123", idExtra=2)
        flightExtra2 = FlightExtra(idFlight="AI123", idExtra=3)
        flightExtra3 = FlightExtra(idFlight="GA789", idExtra=1)
        flightExtra4 = FlightExtra(idFlight="GA789", idExtra=2)
        flightExtra5 = FlightExtra(idFlight="GA789", idExtra=3)
        
        db.session.add(flightExtra1)
        db.session.add(flightExtra2)
        db.session.add(flightExtra3)
        db.session.add(flightExtra4)
        db.session.add(flightExtra5)
        db.session.commit()
        
        ticket1 = Ticket(purchaseDate="2023-12-15 10:00:00+01", ticketClass="Economy", idPassenger=1, idFlight="AI123")
        ticket2 = Ticket(purchaseDate="2023-12-16 12:00:00+01", ticketClass="Business", idPassenger=2, idFlight="EW456")
        ticket3 = Ticket(purchaseDate="2023-12-17 16:00:00+00", ticketClass="First Class", idPassenger=3, idFlight="GA789")
        
        
        # Create a sample booking
        booking1 = Booking(
            bookingDate=datetime.utcnow(),
            idPassenger=prof.id
        )
        
        db.session.add(booking1)
        db.session.commit()
        
        # Associate professor's tickets with the booking
        ticket_prof1 = Ticket(
            purchaseDate=datetime.utcnow(),
            ticketClass="Economy",
            idPassenger=prof.id,
            idFlight="AI123",
            idBooking=booking1.id
        )
        ticket_prof2 = Ticket(
            purchaseDate=datetime.utcnow(),
            ticketClass="Business",
            idPassenger=prof.id,
            idFlight="EW456",
            idBooking=booking1.id
        )
        ticket_prof3 = Ticket(
            purchaseDate=datetime.utcnow(),
            ticketClass="First Class",
            idPassenger=prof.id,
            idFlight="GA789",
            idBooking=booking1.id
        )
        
        db.session.add_all([ticket_prof1, ticket_prof2, ticket_prof3])
        db.session.commit()
        
        
        db.session.add(ticket1)
        db.session.add(ticket2)
        db.session.add(ticket3)
        db.session.commit()
        
        bookedSeat1 = BookedSeat(idSeat=1, idTicket=1)
        bookedSeat2 = BookedSeat(idSeat=2, idTicket=2)
        bookedSeat3 = BookedSeat(idSeat=3, idTicket=3)
        
                # Prenoto posti a sedere per ogni biglietto del professor
        bs1 = BookedSeat(idSeat=1, idTicket=ticket_prof1.id)
        bs2 = BookedSeat(idSeat=2, idTicket=ticket_prof2.id)
        bs3 = BookedSeat(idSeat=3, idTicket=ticket_prof3.id)
        db.session.add_all([bs1, bs2, bs3])
        
        db.session.add(bookedSeat1)
        db.session.add(bookedSeat2)
        db.session.add(bookedSeat3)
        db.session.commit()
        
        ticketExtra1 = TicketExtra(idTicket=1, idExtra=1)
        ticketExtra2 = TicketExtra(idTicket=3, idExtra=1)
        ticketExtra3 = TicketExtra(idTicket=3, idExtra=1)
        
        db.session.add(ticketExtra1)
        db.session.add(ticketExtra2)
        db.session.add(ticketExtra3)

        # Aggiungo extra (bagaglio, WiFi) ai ticket del professor
        te1 = TicketExtra(idTicket=ticket_prof1.id, idExtra=1)
        te2 = TicketExtra(idTicket=ticket_prof2.id, idExtra=3)
        te3 = TicketExtra(idTicket=ticket_prof3.id, idExtra=4)
        db.session.add_all([te1, te2, te3])
        
        db.session.add(ticketExtra1)
        db.session.add(ticketExtra2)
        db.session.add(ticketExtra3)
        db.session.commit()

        
        
        

        
if __name__ == '__main__':
    init_db()
    populate_db()
    
