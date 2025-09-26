from flask_sqlalchemy import SQLAlchemy
from sqlalchemy import text
from pathlib import Path
from contextlib import closing


db = SQLAlchemy()


class City(db.Model):
    __tablename__ = 'City'
    __table_args__ = (
        db.Index('idx_city_name', 'name'),
    )

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(255), nullable=False)


class Airline(db.Model):
    __tablename__ = 'Airline'
    __table_args__ = (
        db.UniqueConstraint('email', name='airline_email_unique'),
    )

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(255), nullable=False)
    iataCode = db.Column(db.String(3), nullable=False, unique=True)
    icaoCode = db.Column(db.String(4), nullable=False, unique=True)
    country = db.Column(db.String(255), nullable=False)
    email = db.Column(db.String(255), nullable=False)
    passwordHash = db.Column(db.String(255), nullable=False)
    requestStatus = db.Column(db.String(50), nullable=False, server_default='pending')

    extras = db.relationship('Extra', secondary='AirlineExtra', backref='airlines')


class Extra(db.Model):
    __tablename__ = 'Extra'

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(255), nullable=False)
    description = db.Column(db.String(500))
    type = db.Column(db.String(50), nullable=False)


class Passenger(db.Model):
    __tablename__ = 'Passenger'
    __table_args__ = (
        db.UniqueConstraint('email', name='passenger_email_unique'),
    )

    id = db.Column(db.Integer, primary_key=True)
    firstName = db.Column(db.String(255), nullable=False)
    lastName = db.Column(db.String(255), nullable=False)
    email = db.Column(db.String(255), nullable=False)
    passwordHash = db.Column(db.String(255), nullable=False)
    birthDate = db.Column(db.Date, nullable=False)
    isAdmin = db.Column(db.Boolean, nullable=False, server_default=db.text('false'))


class Airplane(db.Model):
    __tablename__ = 'Airplane'
    __table_args__ = (
        db.Index('idx_airplane_idairline', 'idAirline'),
    )

    registration = db.Column(db.String(255), primary_key=True)
    model = db.Column(db.String(255), nullable=False)
    idAirline = db.Column(db.Integer, db.ForeignKey('Airline.id'), nullable=False)


class AirplaneConfiguration(db.Model):
    __tablename__ = 'AirplaneConfiguration'

    id = db.Column(db.Integer, primary_key=True)
    idAirplane = db.Column(db.String(255), db.ForeignKey('Airplane.registration'), nullable=False)
    totalRows = db.Column(db.Integer, nullable=False)
    seatsPerRow = db.Column(db.Integer, nullable=False)
    firstClassRows = db.Column(db.Integer, nullable=False, server_default=db.text('0'))
    businessClassRows = db.Column(db.Integer, nullable=False, server_default=db.text('0'))
    economyClassRows = db.Column(db.Integer, nullable=False, server_default=db.text('0'))

    airplane = db.relationship('Airplane', backref=db.backref('configuration', uselist=False))


class Seat(db.Model):
    __tablename__ = 'Seat'
    __table_args__ = (
        db.UniqueConstraint('idAirplane', 'rowNumber', 'seatLetter', name='uq_seat_airplane_row_letter'),
        db.Index('idx_seat_idairplane', 'idAirplane'),
    )

    id = db.Column(db.Integer, primary_key=True)
    rowNumber = db.Column(db.Integer, nullable=False)
    seatLetter = db.Column(db.String(1), nullable=False)
    seatClass = db.Column(db.String(15), nullable=False, server_default='economy')
    idAirplane = db.Column(db.String(255), db.ForeignKey('Airplane.registration'), nullable=False)


class Airport(db.Model):
    __tablename__ = 'Airport'
    __table_args__ = (
        db.Index('idx_airport_idcity', 'idCity'),
    )

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(255), nullable=False)
    idCity = db.Column(db.Integer, db.ForeignKey('City.id'), nullable=False)

    extras = db.relationship('Extra', secondary='AirportExtra', backref='airports')


class Route(db.Model):
    __tablename__ = 'Route'
    __table_args__ = (
        db.CheckConstraint('"departureCity" <> "arrivalCity"', name='ck_route_departure_arrival'),
    )

    id = db.Column(db.Integer, primary_key=True)
    departureCity = db.Column(db.Integer, db.ForeignKey('City.id'), nullable=False)
    arrivalCity = db.Column(db.Integer, db.ForeignKey('City.id'), nullable=False)


class Flight(db.Model):
    __tablename__ = 'Flight'
    __table_args__ = (
        db.UniqueConstraint('flightCode', name='flight_flightcode_unique'),
        db.CheckConstraint('"arrivalRealTime" >= "departureRealTime"', name='ck_flight_real_times'),
        db.CheckConstraint('("arrivalTime" IS NULL OR "departureTime" IS NULL OR "arrivalTime" >= "departureTime")', name='ck_flight_schedule_times'),
        db.CheckConstraint('("economyPrice" IS NULL OR "economyPrice" >= 0)', name='ck_flight_economy_price'),
        db.CheckConstraint('("firstClassPrice" IS NULL OR "firstClassPrice" >= 0)', name='ck_flight_first_price'),
        db.CheckConstraint('("businessPrice" IS NULL OR "businessPrice" >= 0)', name='ck_flight_business_price'),
        db.Index('idx_flight_idroute', 'idRoute'),
        db.Index('idx_flight_idairplane', 'idAirplane'),
        db.Index('idx_flight_economyprice', 'economyPrice'),
        db.Index('idx_flight_flightcode', 'flightCode'),
    )

    id = db.Column(db.Integer, primary_key=True)
    flightCode = db.Column(db.String(255), nullable=False)
    departureRealTime = db.Column(db.DateTime(timezone=True), nullable=False)
    arrivalRealTime = db.Column(db.DateTime(timezone=True), nullable=False)
    departureTime = db.Column(db.DateTime(timezone=True))
    arrivalTime = db.Column(db.DateTime(timezone=True))
    idRoute = db.Column(db.Integer, db.ForeignKey('Route.id'), nullable=False)
    idAirplane = db.Column(db.String(255), db.ForeignKey('Airplane.registration'), nullable=False)
    economyPrice = db.Column(db.Numeric(10, 2))
    firstClassPrice = db.Column(db.Numeric(10, 2))
    businessPrice = db.Column(db.Numeric(10, 2))

    extras = db.relationship('Extra', secondary='FlightExtra', backref='flights')


class AirlineExtra(db.Model):
    __tablename__ = 'AirlineExtra'
    __table_args__ = (
        db.UniqueConstraint('idAirline', 'idExtra', name='uq_airlineextra_airline_extra'),
        db.Index('idx_airlineextra_idairline', 'idAirline'),
    )

    id = db.Column(db.Integer, primary_key=True)
    idAirline = db.Column(db.Integer, db.ForeignKey('Airline.id'), nullable=False)
    idExtra = db.Column(db.Integer, db.ForeignKey('Extra.id'), nullable=False)
    price = db.Column(db.Numeric(10, 2))


class AirportExtra(db.Model):
    __tablename__ = 'AirportExtra'
    __table_args__ = (
        db.UniqueConstraint('idAirport', 'idExtra', name='uq_airportextra_airport_extra'),
        db.Index('idx_airportextra_idairport', 'idAirport'),
    )

    id = db.Column(db.Integer, primary_key=True)
    idAirport = db.Column(db.Integer, db.ForeignKey('Airport.id'), nullable=False)
    idExtra = db.Column(db.Integer, db.ForeignKey('Extra.id'), nullable=False)
    price = db.Column(db.Numeric(10, 2))


class AirlineRoute(db.Model):
    __tablename__ = 'AirlineRoute'
    __table_args__ = (
        db.UniqueConstraint('idAirline', 'idRoute', name='uq_airlineroute_airline_route'),
        db.Index('idx_airlineroute_idairline', 'idAirline'),
        db.Index('idx_airlineroute_idroute', 'idRoute'),
    )

    id = db.Column(db.Integer, primary_key=True)
    idAirline = db.Column(db.Integer, db.ForeignKey('Airline.id'), nullable=False)
    idRoute = db.Column(db.Integer, db.ForeignKey('Route.id'), nullable=False)


class FlightExtra(db.Model):
    __tablename__ = 'FlightExtra'
    __table_args__ = (
        db.UniqueConstraint('idFlight', 'idExtra', name='uq_flightextra_flight_extra'),
        db.Index('idx_flightextra_idflight', 'idFlight'),
    )

    id = db.Column(db.Integer, primary_key=True)
    idFlight = db.Column(db.Integer, db.ForeignKey('Flight.id'), nullable=False)
    idExtra = db.Column(db.Integer, db.ForeignKey('Extra.id'), nullable=False)
    price = db.Column(db.Numeric(10, 2))


class Booking(db.Model):
    __tablename__ = 'Booking'

    id = db.Column(db.Integer, primary_key=True)
    bookingDate = db.Column(db.DateTime(timezone=True), nullable=False, server_default=db.func.now())
    idPassenger = db.Column(db.Integer, db.ForeignKey('Passenger.id'), nullable=False)

    tickets = db.relationship('Ticket', backref='booking', lazy=True)


class Ticket(db.Model):
    __tablename__ = 'Ticket'
    __table_args__ = (
        db.Index('idx_ticket_idpassenger', 'idPassenger'),
        db.Index('idx_ticket_idflight', 'idFlight'),
    )

    id = db.Column(db.Integer, primary_key=True)
    purchaseDate = db.Column(db.DateTime(timezone=True), nullable=False)
    ticketClass = db.Column(db.String(50), nullable=False)
    idPassenger = db.Column(db.Integer, db.ForeignKey('Passenger.id'), nullable=False)
    idFlight = db.Column(db.Integer, db.ForeignKey('Flight.id'), nullable=False)
    idBooking = db.Column(db.Integer, db.ForeignKey('Booking.id'))
    passengerFirstName = db.Column(db.String(255), nullable=False)
    passengerLastName = db.Column(db.String(255), nullable=False)
    seatSelectionPrice = db.Column(db.Numeric(10, 2), nullable=False, server_default=db.text('0.00'))
    isSeatManuallySelected = db.Column(db.Boolean, nullable=False, server_default=db.text('false'))

    extras = db.relationship('Extra', secondary='TicketExtra', backref='tickets')


class BookedSeat(db.Model):
    __tablename__ = 'BookedSeat'
    __table_args__ = (
        db.UniqueConstraint('idTicket', 'idSeat', name='uq_bookedseat_ticket_seat'),
        db.Index('idx_bookedseat_idseat', 'idSeat'),
        db.Index('idx_bookedseat_idticket', 'idTicket'),
    )

    id = db.Column(db.Integer, primary_key=True)
    idSeat = db.Column(db.Integer, db.ForeignKey('Seat.id'), nullable=False)
    idTicket = db.Column(db.Integer, db.ForeignKey('Ticket.id'), nullable=False)


class TicketExtra(db.Model):
    __tablename__ = 'TicketExtra'
    __table_args__ = (
        db.UniqueConstraint('idTicket', 'idExtra', name='uq_ticketextra_ticket_extra'),
    )

    id = db.Column(db.Integer, primary_key=True)
    idTicket = db.Column(db.Integer, db.ForeignKey('Ticket.id'), nullable=False)
    idExtra = db.Column(db.Integer, db.ForeignKey('Extra.id'), nullable=False)
    price = db.Column(db.Numeric(10, 2))


def initialize_database(app):
    db.init_app(app)

    with app.app_context():
        engine = db.engine
        _ensure_pgcrypto_extension(engine)
        db.create_all()
        _ensure_booked_seat_trigger(engine)
        _seed_database(engine)


def _seed_database(engine):
    seed_file = Path(__file__).with_name('init.sql')
    if not seed_file.exists():
        return

    with engine.connect() as connection:
        city_count = connection.execute(text('SELECT COUNT(*) FROM "City"')).scalar()
    if city_count and city_count > 0:
        return

    sql = seed_file.read_text().strip()
    if not sql:
        return

    with closing(engine.raw_connection()) as raw_conn:
        with closing(raw_conn.cursor()) as cursor:
            cursor.execute(sql)
        raw_conn.commit()


def _ensure_pgcrypto_extension(engine):
    with engine.begin() as connection:
        connection.execute(text('CREATE EXTENSION IF NOT EXISTS pgcrypto'))


def _ensure_booked_seat_trigger(engine):
    trigger_function = '''
    CREATE OR REPLACE FUNCTION trg_check_booked_seat()
    RETURNS TRIGGER AS $$
    DECLARE
        v_flight_id INT;
        v_flight_airplane VARCHAR(255);
        v_seat_airplane   VARCHAR(255);
        v_exists INT;
    BEGIN
        SELECT "idFlight" INTO v_flight_id FROM "Ticket" WHERE "id" = NEW."idTicket";
        IF v_flight_id IS NULL THEN
            RAISE EXCEPTION 'Ticket % non esiste o non ha idFlight valido', NEW."idTicket";
        END IF;

        SELECT "idAirplane" INTO v_flight_airplane FROM "Flight" WHERE "id" = v_flight_id;
        SELECT "idAirplane" INTO v_seat_airplane FROM "Seat" WHERE "id" = NEW."idSeat";

        IF v_flight_airplane IS NULL OR v_seat_airplane IS NULL OR v_flight_airplane <> v_seat_airplane THEN
            RAISE EXCEPTION 'Il posto % non appartiene all''aeromobile del volo %', NEW."idSeat", v_flight_id;
        END IF;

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
    '''

    drop_trigger = 'DROP TRIGGER IF EXISTS trg_prevent_double_booking ON "BookedSeat";'
    create_trigger = '''
    CREATE TRIGGER trg_prevent_double_booking
    BEFORE INSERT OR UPDATE ON "BookedSeat"
    FOR EACH ROW EXECUTE FUNCTION trg_check_booked_seat();
    '''

    with engine.begin() as connection:
        connection.execute(text(trigger_function))
        connection.execute(text(drop_trigger))
        connection.execute(text(create_trigger))
