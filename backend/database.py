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
    hasWifi = db.Column(db.Boolean, nullable=False)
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
    
    


def init_db(app):
    with app.app_context():
        db.create_all()
        db.session.commit()

def is_db_populated():
    # Verifica se ci sono già dati nelle tabelle principali
    return bool(City.query.first() and 
                Airline.query.first() and 
                Extra.query.first() and 
                Passenger.query.first() and
                AirlineExtra.query.first() and
                AirportExtra.query.first())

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
        
        # Extra con tipi corretti secondo il documento fornito
        extra1 = Extra(name="Bagaglio da stiva", description="Bagaglio da stiva standard", type='airline')
        extra2 = Extra(name="Bagaglio a mano extra", description="Bagaglio a mano aggiuntivo", type='airline')
        extra3 = Extra(name="Posto con spazio extra", description="Posto con spazio extra per le gambe", type='seat')
        extra4 = Extra(name="Selezione del posto", description="Selezione anticipata del posto a sedere", type='airline')
        extra5 = Extra(name="Priority boarding", description="Imbarco prioritario", type='airline')
        extra6 = Extra(name="Snack a bordo", description="Cibo e bevande durante il volo", type='flight')
        extra7 = Extra(name="Wi-Fi a bordo", description="Accesso WiFi durante il volo", type='airplane')
        extra8 = Extra(name="Accesso lounge", description="Accesso alla sala VIP dell'aeroporto", type='airport')
        extra9 = Extra(name="Assicurazione viaggio", description="Copertura assicurativa per il volo", type='ticket')
        extra10 = Extra(name="Fast track sicurezza", description="Corsia rapida ai controlli di sicurezza", type='airport')
        
        db.session.add_all([extra1, extra2, extra3, extra4, extra5, 
                           extra6, extra7, extra8, extra9, extra10])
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
        
        # Configurazione degli aerei
        config1 = AirplaneConfiguration(
            idAirplane="EI-DUA",
            totalRows=10,
            seatsPerRow=6,
            firstClassRows=1,
            businessClassRows=2,
            economyClassRows=7,
            firstClassPrice=150.00,
            businessClassPrice=100.00,
            economyClassPrice=50.00
        )
        
        config2 = AirplaneConfiguration(
            idAirplane="D-ABYZ",
            totalRows=12,
            seatsPerRow=6,
            firstClassRows=2,
            businessClassRows=2,
            economyClassRows=8,
            firstClassPrice=180.00,
            businessClassPrice=120.00,
            economyClassPrice=60.00
        )
        
        config3 = AirplaneConfiguration(
            idAirplane="N123GA",
            totalRows=20,
            seatsPerRow=8,
            firstClassRows=3,
            businessClassRows=4,
            economyClassRows=13,
            firstClassPrice=250.00,
            businessClassPrice=180.00,
            economyClassPrice=80.00
        )
        
        db.session.add(config1)
        db.session.add(config2)
        db.session.add(config3)
        db.session.commit()
        
        seat1 = Seat(rowNumber=1, seatLetter="A", hasMoreSpace=True, idAirplane="EI-DUA", seatClass="first")
        seat2 = Seat(rowNumber=1, seatLetter="B", hasMoreSpace=False, idAirplane="EI-DUA", seatClass="first")
        seat3 = Seat(rowNumber=1, seatLetter="C", hasMoreSpace=False, idAirplane="EI-DUA", seatClass="first")
        
        seat4 = Seat(rowNumber=2, seatLetter="A", hasMoreSpace=False, idAirplane="EI-DUA", seatClass="business")
        seat5 = Seat(rowNumber=2, seatLetter="B", hasMoreSpace=False, idAirplane="EI-DUA", seatClass="business")
        seat6 = Seat(rowNumber=2, seatLetter="C", hasMoreSpace=False, idAirplane="EI-DUA", seatClass="business")
        
        # Aggiungi altri posti in classe economy
        seat7 = Seat(rowNumber=3, seatLetter="A", hasMoreSpace=False, idAirplane="EI-DUA", seatClass="economy")
        seat8 = Seat(rowNumber=3, seatLetter="B", hasMoreSpace=False, idAirplane="EI-DUA", seatClass="economy")
        seat9 = Seat(rowNumber=3, seatLetter="C", hasMoreSpace=False, idAirplane="EI-DUA", seatClass="economy")
        
        db.session.add(seat1)
        db.session.add(seat2)
        db.session.add(seat3)
        db.session.add(seat4)
        db.session.add(seat5)
        db.session.add(seat6)
        db.session.add(seat7)
        db.session.add(seat8)
        db.session.add(seat9)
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
        
        # Assegnazione degli extra alle entità appropriate
        # Extra aeroportuali
        airportExtra1 = AirportExtra(idAirport=1, idExtra=8, price=35.00)  # Accesso lounge a Fiumicino
        airportExtra2 = AirportExtra(idAirport=1, idExtra=10, price=15.00) # Fast track a Fiumicino
        airportExtra3 = AirportExtra(idAirport=2, idExtra=8, price=35.00)  # Accesso lounge a Malpensa
        airportExtra4 = AirportExtra(idAirport=2, idExtra=10, price=15.00) # Fast track a Malpensa
        airportExtra5 = AirportExtra(idAirport=5, idExtra=8, price=35.00)  # Accesso lounge a JFK
        airportExtra6 = AirportExtra(idAirport=5, idExtra=10, price=15.00) # Fast track a JFK
        
        db.session.add_all([airportExtra1, airportExtra2, airportExtra3, 
                          airportExtra4, airportExtra5, airportExtra6])
        db.session.commit()
        
        # Extra compagnie aeree
        airlineExtra1 = AirlineExtra(idAirline=1, idExtra=1, price=get_default_extra_price('airline', "Bagaglio da stiva"))  # Bagaglio da stiva per Air Italia
        airlineExtra2 = AirlineExtra(idAirline=1, idExtra=2, price=get_default_extra_price('airline', "Bagaglio a mano extra"))  # Bagaglio a mano extra per Air Italia
        airlineExtra3 = AirlineExtra(idAirline=1, idExtra=4, price=get_default_extra_price('airline', "Selezione del posto"))  # Selezione posto per Air Italia
        airlineExtra4 = AirlineExtra(idAirline=1, idExtra=5, price=get_default_extra_price('airline', "Priority boarding"))  # Priority boarding per Air Italia
        airlineExtra5 = AirlineExtra(idAirline=2, idExtra=1, price=get_default_extra_price('airline', "Bagaglio da stiva"))  # Bagaglio da stiva per Euro Wings
        airlineExtra6 = AirlineExtra(idAirline=2, idExtra=5, price=get_default_extra_price('airline', "Priority boarding"))  # Priority boarding per Euro Wings
        airlineExtra7 = AirlineExtra(idAirline=3, idExtra=1, price=get_default_extra_price('airline', "Bagaglio da stiva"))  # Bagaglio da stiva per Global Air
        airlineExtra8 = AirlineExtra(idAirline=3, idExtra=2, price=get_default_extra_price('airline', "Bagaglio a mano extra"))  # Bagaglio a mano extra per Global Air
        
        db.session.add_all([airlineExtra1, airlineExtra2, airlineExtra3, airlineExtra4, 
                          airlineExtra5, airlineExtra6, airlineExtra7, airlineExtra8])
        db.session.commit()
        
        # Extra aerei
        airplaneExtra1 = AirplaneExtra(idAirplane="EI-DUA", idExtra=7, price=get_default_extra_price('airplane', "Wi-Fi a bordo"))  # WiFi a bordo per Boeing 737-800
        airplaneExtra2 = AirplaneExtra(idAirplane="D-ABYZ", idExtra=7, price=get_default_extra_price('airplane', "Wi-Fi a bordo"))  # WiFi a bordo per Airbus A320
        airplaneExtra3 = AirplaneExtra(idAirplane="N123GA", idExtra=7, price=get_default_extra_price('airplane', "Wi-Fi a bordo"))  # WiFi a bordo per Boeing 787
        
        db.session.add_all([airplaneExtra1, airplaneExtra2, airplaneExtra3])
        db.session.commit()
        
        # Extra posti
        seatExtra1 = SeatExtra(idSeat=1, idExtra=3, price=get_default_extra_price('seat', "Posto con spazio extra"))  # Posto con spazio extra (1A)
        
        db.session.add(seatExtra1)
        db.session.commit()
        
        # Extra voli
        flightExtra1 = FlightExtra(idFlight=flight1.id, idExtra=6, price=get_default_extra_price('flight', "Snack a bordo"))  # Snack a bordo per volo AI123
        flightExtra2 = FlightExtra(idFlight=flight3.id, idExtra=6, price=get_default_extra_price('flight', "Snack a bordo"))  # Snack a bordo per volo GA789
        
        db.session.add_all([flightExtra1, flightExtra2])
        db.session.commit()
        
        ticket1 = Ticket(purchaseDate="2023-12-15 10:00:00+01", ticketClass="Economy", idPassenger=1, idFlight=flight1.id)
        ticket2 = Ticket(purchaseDate="2023-12-16 12:00:00+01", ticketClass="Business", idPassenger=2, idFlight=flight2.id)
        ticket3 = Ticket(purchaseDate="2023-12-17 16:00:00+00", ticketClass="First Class", idPassenger=3, idFlight=flight3.id)
        
        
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
            idFlight=flight1.id,
            idBooking=booking1.id
        )
        ticket_prof2 = Ticket(
            purchaseDate=datetime.utcnow(),
            ticketClass="Business",
            idPassenger=prof.id,
            idFlight=flight2.id,
            idBooking=booking1.id
        )
        ticket_prof3 = Ticket(
            purchaseDate=datetime.utcnow(),
            ticketClass="First Class",
            idPassenger=prof.id,
            idFlight=flight3.id,
            idBooking=booking1.id
        )
        
        db.session.add_all([ticket_prof1, ticket_prof2, ticket_prof3])
        db.session.commit()
        
        
        db.session.add(ticket1)
        db.session.add(ticket2)
        db.session.add(ticket3)
        db.session.commit()
        
        bookedSeat1 = BookedSeat(idSeat=1, idTicket=ticket_prof1.id)
        bookedSeat2 = BookedSeat(idSeat=2, idTicket=ticket_prof2.id)
        bookedSeat3 = BookedSeat(idSeat=3, idTicket=ticket_prof3.id)
        
                # Prenoto posti a sedere per ogni biglietto del professor
        bs1 = BookedSeat(idSeat=1, idTicket=ticket_prof1.id)
        bs2 = BookedSeat(idSeat=2, idTicket=ticket_prof2.id)
        bs3 = BookedSeat(idSeat=3, idTicket=ticket_prof3.id)
        db.session.add_all([bs1, bs2, bs3])
        
        db.session.add(bookedSeat1)
        db.session.add(bookedSeat2)
        db.session.add(bookedSeat3)
        db.session.commit()
        
        # Assegnazione degli extra ai biglietti
        ticketExtra1 = TicketExtra(idTicket=ticket_prof1.id, idExtra=9, price=get_default_extra_price('ticket', "Assicurazione viaggio"))   # Assicurazione viaggio per il biglietto 1
        ticketExtra2 = TicketExtra(idTicket=ticket_prof2.id, idExtra=9, price=get_default_extra_price('ticket', "Assicurazione viaggio"))   # Assicurazione viaggio per il biglietto 2
        ticketExtra3 = TicketExtra(idTicket=ticket_prof3.id, idExtra=9, price=get_default_extra_price('ticket', "Assicurazione viaggio"))   # Assicurazione viaggio per il biglietto 3
        
        # Aggiungo extra ai ticket del professor
        te1 = TicketExtra(idTicket=ticket_prof1.id, idExtra=9, price=get_default_extra_price('ticket', "Assicurazione viaggio"))   # Assicurazione per primo biglietto prof
        te2 = TicketExtra(idTicket=ticket_prof2.id, idExtra=9, price=get_default_extra_price('ticket', "Assicurazione viaggio"))   # Assicurazione per secondo biglietto prof
        te3 = TicketExtra(idTicket=ticket_prof3.id, idExtra=9, price=get_default_extra_price('ticket', "Assicurazione viaggio"))   # Assicurazione per terzo biglietto prof
        
        db.session.add_all([ticketExtra1, ticketExtra2, ticketExtra3, te1, te2, te3])
        db.session.commit()

        
        
        

        
if __name__ == '__main__':
    init_db()
    populate_db()
    
def get_default_extra_price(extra_type, extra_name=None):
    """
    Restituisce il prezzo base predefinito per un tipo di extra.
    Se extra_name è specificato, cerca di trovare un prezzo più specifico per quell'extra.
    """
    # Prezzi predefiniti per tipo di extra
    price_by_type = {
        'airline': 20.00,
        'airplane': 10.00,
        'seat': 30.00,
        'airport': 15.00,
        'flight': 8.00,
        'ticket': 25.00
    }
    
    # Prezzi specifici per nome dell'extra
    price_by_name = {
        'Bagaglio da stiva': 50.00,
        'Bagaglio a mano extra': 20.00,
        'Posto con spazio extra': 30.00,
        'Selezione del posto': 15.00,
        'Priority boarding': 12.00,
        'Snack a bordo': 8.00,
        'Wi-Fi a bordo': 10.00,
        'Accesso lounge': 35.00,
        'Assicurazione viaggio': 25.00,
        'Fast track sicurezza': 15.00
    }
    
    if extra_name and extra_name in price_by_name:
        return price_by_name[extra_name]
    
    return price_by_type.get(extra_type, 0.00)
