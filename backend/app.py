from flask import Flask, request, jsonify
from database import db, init_db, populate_db, Passenger, Ticket, Flight, Route, City, BookedSeat, Seat, TicketExtra, Extra, Airline, Airplane, AirlineRoute, FlightExtra, AirlineExtra, AirportExtra, Airport, is_db_populated
from flask_cors import CORS
import bcrypt
from datetime import datetime, timedelta
# from email_validator import validate_email, EmailNotValidError
import re
import os
from flask_jwt_extended import JWTManager, create_access_token, get_jwt_identity, jwt_required
app = Flask(__name__)
app.config['SQLALCHEMY_DATABASE_URI'] = 'postgresql://postgres:postgres@db:5432/skyroute_db'
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False

# Configurazione JWT
app.config['JWT_SECRET_KEY'] = os.environ.get('JWT_SECRET_KEY', 'super-secret-key-temporaneo')  # Cambia in produzione!
app.config['JWT_ACCESS_TOKEN_EXPIRES'] = timedelta(hours=24)
jwt = JWTManager(app)

# Configurazione CORS con supporto per le credenziali
CORS(app, supports_credentials=True, resources={r"/*": {"origins": "http://localhost:4200"}})

db.init_app(app)

# def validate_password(password):
#     """
#     Valida la password secondo i seguenti criteri:
#     - Minimo 8 caratteri
#     - Almeno una lettera maiuscola
#     - Almeno una lettera minuscola
#     - Almeno un numero
#     - Almeno un carattere speciale
#     """
#     if len(password) < 8:
#         return False, "La password deve essere di almeno 8 caratteri"
#     if not re.search(r"[A-Z]", password):
#         return False, "La password deve contenere almeno una lettera maiuscola"
#     if not re.search(r"[a-z]", password):
#         return False, "La password deve contenere almeno una lettera minuscola"
#     if not re.search(r"\d", password):
#         return False, "La password deve contenere almeno un numero"
#     if not re.search(r"[!@#$%^&*(),.?\":{}|<>]", password):
#         return False, "La password deve contenere almeno un carattere speciale"
#     return True, "Password valida"

@app.route('/test', methods=['POST'])
def test():
    return jsonify({'message': 'Test completato con successo'}), 200

@app.route('/register', methods=['POST'])
def register():
    try:
        data = request.get_json()
        
        # Validazione dei dati richiesti
        required_fields = ['firstName', 'lastName', 'email', 'password', 'birthDate']
        for field in required_fields:
            if field not in data:
                return jsonify({'error': f'Il campo {field} è obbligatorio'}), 400
        
        # Validazione email
        # try:
        #     email_info = validate_email(data['email'], check_deliverability=False)
        #     email = email_info.normalized
        # except EmailNotValidError as e:
        #     return jsonify({'error': str(e)}), 400
        email = data['email']
        # Controllo se l'email esiste già
        if Passenger.query.filter_by(email=email).first():
            return jsonify({'error': 'Email già registrata'}), 400
            
        # Validazione password
        # is_valid, msg = validate_password(data['password'])
        # if not is_valid:
        #     return jsonify({'error': msg}), 400
        # Validazione data di nascita
        try:
            birth_date = datetime.strptime(data['birthDate'], '%Y-%m-%d').date()
            if birth_date > datetime.now().date():
                return jsonify({'error': 'La data di nascita non può essere nel futuro'}), 400
        except ValueError:
            return jsonify({'error': 'Formato data non valido. Usa YYYY-MM-DD'}), 400
            
        # Hash della password
        salt = bcrypt.gensalt()
        password_hash = bcrypt.hashpw(data['password'].encode('utf-8'), salt)
        
        # Creazione nuovo passeggero
        new_passenger = Passenger(
            firstName=data['firstName'],
            lastName=data['lastName'],
            email=email,
            passwordHash=password_hash.decode('utf-8'),
            birthDate=birth_date
        )
        
        # Salvataggio nel database
        db.session.add(new_passenger)
        db.session.commit()
        
        # Crea token JWT
        access_token = create_access_token(identity=email)
        
        return jsonify({
            'message': 'Registrazione completata con successo',
            'user': {
                'id': new_passenger.id,
                'firstName': new_passenger.firstName,
                'lastName': new_passenger.lastName,
                'email': new_passenger.email
            },
            'access_token': access_token
        }), 201
        
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': 'Errore durante la registrazione: ' + str(e)}), 500

@app.route('/login', methods=['POST'])
def login():
    try:
        data = request.get_json()
        email = data['email']
        password = data['password']
        
        # Prima verifica se è un passeggero
        passenger = Passenger.query.filter_by(email=email).first()
        if passenger:
            # Verifica password
            if bcrypt.checkpw(password.encode('utf-8'), passenger.passwordHash.encode('utf-8')):
                # Crea token JWT
                access_token = create_access_token(identity=email)
                
                response = jsonify({
                    'message': 'Login completato con successo',
                    'user': {
                        'id': passenger.id,
                        'firstName': passenger.firstName,
                        'lastName': passenger.lastName,
                        'email': passenger.email,
                        'type': 'passenger'
                    },
                    'access_token': access_token
                })
                
                return response, 200
            else:
                return jsonify({'error': 'Password errata'}), 401
        
        # Se non è un passeggero, verifica se è una compagnia aerea
        airline = Airline.query.filter_by(email=email).first()
        if airline:
            # Verifica status
            if airline.requestStatus != 'accepted':
                return jsonify({'error': 'La tua richiesta di registrazione è ancora ' + ('in attesa di approvazione' if airline.requestStatus == 'pending' else 'stata rifiutata')}), 403
            
            # Verifica password
            if bcrypt.checkpw(password.encode('utf-8'), airline.passwordHash.encode('utf-8')):
                # Crea token JWT
                access_token = create_access_token(identity=email)
                
                response = jsonify({
                    'message': 'Login completato con successo',
                    'user': {
                        'id': airline.id,
                        'name': airline.name,
                        'iataCode': airline.iataCode,
                        'icaoCode': airline.icaoCode,
                        'email': airline.email,
                        'type': 'airline'
                    },
                    'access_token': access_token
                })
                
                return response, 200
            else:
                return jsonify({'error': 'Password errata'}), 401
        
        # Se non è né un passeggero né una compagnia aerea
        return jsonify({'error': 'Email non trovata'}), 404
        
    except Exception as e:
        return jsonify({'error': 'Errore durante il login: ' + str(e)}), 500

@app.route('/login', methods=['OPTIONS'])
def handle_login_preflight():
    response = jsonify({'message': 'preflight accepted'})
    return response, 200

@app.route('/get/user', methods=['GET'])
@jwt_required()
def get_user():
    try:
        # Ottieni l'email dall'identità del token JWT
        current_user_email = get_jwt_identity()
            
        # Verifica se è un passeggero
        passenger = Passenger.query.filter_by(email=current_user_email).first()
        if passenger:
            return jsonify({
                'id': passenger.id,
                'firstName': passenger.firstName,
                'lastName': passenger.lastName,
                'email': passenger.email,
                'birthDate': passenger.birthDate.isoformat() if passenger.birthDate else None,
                'type': 'passenger'
            }), 200
        
        # Verifica se è una compagnia aerea
        airline = Airline.query.filter_by(email=current_user_email).first()
        if airline:
            # Controlla se la compagnia aerea è stata approvata
            if airline.requestStatus != 'accepted':
                return jsonify({'error': 'La tua richiesta di registrazione è ancora ' + ('in attesa di approvazione' if airline.requestStatus == 'pending' else 'stata rifiutata')}), 403
                
            return jsonify({
                'id': airline.id,
                'name': airline.name,
                'iataCode': airline.iataCode,
                'icaoCode': airline.icaoCode,
                'country': airline.country,
                'email': airline.email,
                'type': 'airline'
            }), 200
            
        # Se non è né un passeggero né una compagnia aerea
        return jsonify({'error': 'Utente non trovato'}), 404
            
    except Exception as e:
        return jsonify({'error': 'Errore durante il recupero dei dati: ' + str(e)}), 500

@app.route('/get/tickets', methods=['GET'])
@jwt_required()
def get_user_tickets():
    try:
        # Ottieni l'email dall'identità del token JWT
        current_user_email = get_jwt_identity()
            
        passenger = Passenger.query.filter_by(email=current_user_email).first()
        if not passenger:
            return jsonify({'error': 'Utente non trovato'}), 404
            
        # Recupera i biglietti dell'utente
        # Correggo l'alias della tabella City per evitare l'errore cartesiano e missing FROM-clause
        departure_city = db.aliased(City)
        arrival_city = db.aliased(City)
        
        tickets_query = db.session.query(
            Ticket, Flight, Route, 
            departure_city.name.label('departureCity'), 
            arrival_city.name.label('arrivalCity')
        ).join(
            Flight, Ticket.idFlight == Flight.flightCode
        ).join(
            Route, Flight.idRoute == Route.id
        ).join(
            departure_city, Route.departureCity == departure_city.id
        ).join(
            arrival_city, Route.arrivalCity == arrival_city.id
        ).filter(
            Ticket.idPassenger == passenger.id
        ).all()
        
        tickets_data = []
        for ticket, flight, route, departureCity, arrivalCity in tickets_query:
            # Recupera gli extra per il biglietto
            ticket_extras = db.session.query(
                Extra
            ).join(
                TicketExtra, Extra.id == TicketExtra.idExtra
            ).filter(
                TicketExtra.idTicket == ticket.id
            ).all()
            
            extras_data = [{'id': extra.id, 'name': extra.name, 'description': extra.description, 'price': float(extra.price)} for extra in ticket_extras]
            
            # Recupera il posto prenotato
            booked_seat = db.session.query(
                Seat
            ).join(
                BookedSeat, Seat.id == BookedSeat.idSeat
            ).filter(
                BookedSeat.idTicket == ticket.id
            ).first()
            
            seat_data = {}
            if booked_seat:
                seat_data = {
                    'id': booked_seat.id,
                    'rowNumber': booked_seat.rowNumber,
                    'seatLetter': booked_seat.seatLetter,
                    'hasMoreSpace': booked_seat.hasMoreSpace
                }
            else:
                seat_data = {
                    'id': 0,
                    'rowNumber': 0,
                    'seatLetter': '',
                    'hasMoreSpace': False
                }
            
            ticket_data = {
                'id': ticket.id,
                'flightCode': flight.flightCode,
                'purchaseDate': ticket.purchaseDate.isoformat(),
                'ticketClass': ticket.ticketClass,
                'departure': departureCity,
                'arrival': arrivalCity,
                'departureRealTime': flight.departureRealTime.isoformat(),
                'arrivalRealTime': flight.arrivalRealTime.isoformat(),
                'status': 'completed' if flight.arrivalRealTime < datetime.now() else 'upcoming',
                'extras': extras_data,
                'seat': seat_data
            }
            
            # Aggiungi prezzi in base alla classe del biglietto
            if ticket.ticketClass == 'Economy':
                ticket_data['price'] = float(flight.economyPrice) if flight.economyPrice else 0.0
            elif ticket.ticketClass == 'Business':
                ticket_data['price'] = float(flight.businessPrice) if flight.businessPrice else 0.0
            elif ticket.ticketClass == 'First Class':
                ticket_data['price'] = float(flight.firstClassPrice) if flight.firstClassPrice else 0.0
            else:
                ticket_data['price'] = 0.0
                
            tickets_data.append(ticket_data)
        
        return jsonify(tickets_data), 200
    except Exception as e:
        print(f"Errore nel recupero dei biglietti: {str(e)}")
        return jsonify({'error': 'Errore durante il recupero dei biglietti: ' + str(e)}), 500

@app.route('/')
def hello():
    return "Backend Flask funziona! Connessione al DB: " + str(db.engine.pool.status())

@app.route('/get/user', methods=['OPTIONS'])
def handle_user_preflight():
    response = jsonify({'message': 'preflight accepted'})
    return response, 200

@app.route('/get/tickets', methods=['OPTIONS'])
def handle_tickets_preflight():
    response = jsonify({'message': 'preflight accepted'})
    return response, 200

@app.route('/verify-token', methods=['GET'])
@jwt_required()
def verify_token():
    # Se arriviamo qui, il token è valido
    current_user = get_jwt_identity()
    return jsonify(valid=True, user=current_user), 200

@app.route('/verify-token', methods=['OPTIONS'])
def handle_verify_token_preflight():
    response = jsonify({'message': 'preflight accepted'})
    return response, 200

@app.route('/register-airline', methods=['POST'])
def register_airline():
    try:
        data = request.get_json()
        
        # Validazione dei dati richiesti
        required_fields = ['name', 'iataCode', 'icaoCode', 'country', 'email', 'password']
        for field in required_fields:
            if field not in data:
                return jsonify({'error': f'Il campo {field} è obbligatorio'}), 400
        
        # Validazione email
        email = data['email']
        # Controllo se l'email esiste già
        if Airline.query.filter_by(email=email).first():
            return jsonify({'error': 'Email già registrata'}), 400
            
        # Controllo se i codici IATA e ICAO esistono già
        if Airline.query.filter_by(iataCode=data['iataCode']).first():
            return jsonify({'error': 'Codice IATA già registrato'}), 400
            
        if Airline.query.filter_by(icaoCode=data['icaoCode']).first():
            return jsonify({'error': 'Codice ICAO già registrato'}), 400
            
        # Hash della password
        salt = bcrypt.gensalt()
        password_hash = bcrypt.hashpw(data['password'].encode('utf-8'), salt)
        
        # Creazione nuova compagnia aerea con stato richiesta 'pending'
        new_airline = Airline(
            name=data['name'],
            iataCode=data['iataCode'],
            icaoCode=data['icaoCode'],
            country=data['country'],
            email=email,
            passwordHash=password_hash.decode('utf-8'),
            requestStatus='pending'
        )
        
        # Salvataggio nel database
        db.session.add(new_airline)
        db.session.commit()
        
        return jsonify({
            'message': 'Richiesta di registrazione inviata con successo',
            'status': 'pending'
        }), 201
        
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': 'Errore durante la registrazione: ' + str(e)}), 500

@app.route('/register-airline', methods=['OPTIONS'])
def handle_register_airline_preflight():
    response = jsonify({'message': 'preflight accepted'})
    return response, 200

@app.route('/airlines/pending', methods=['GET'])
def get_pending_airlines():
    try:
        # Recupera le compagnie aeree con stato 'pending'
        pending_airlines = Airline.query.filter_by(requestStatus='pending').all()
        
        airlines_data = []
        for airline in pending_airlines:
            airlines_data.append({
                'id': airline.id,
                'name': airline.name,
                'iataCode': airline.iataCode,
                'icaoCode': airline.icaoCode,
                'country': airline.country,
                'email': airline.email,
                'requestStatus': airline.requestStatus
            })
        
        return jsonify(airlines_data), 200
    except Exception as e:
        return jsonify({'error': 'Errore nel recupero delle richieste: ' + str(e)}), 500

@app.route('/airlines/pending', methods=['OPTIONS'])
def handle_pending_airlines_preflight():
    response = jsonify({'message': 'preflight accepted'})
    return response, 200

@app.route('/airlines/<int:airline_id>/approve', methods=['PUT'])
def approve_airline(airline_id):
    try:
        airline = Airline.query.get(airline_id)
        if not airline:
            return jsonify({'error': 'Compagnia aerea non trovata'}), 404
            
        airline.requestStatus = 'accepted'
        db.session.commit()
        
        return jsonify({
            'message': 'Compagnia aerea approvata con successo',
            'airline': {
                'id': airline.id,
                'name': airline.name,
                'requestStatus': airline.requestStatus
            }
        }), 200
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': 'Errore nell\'approvazione della compagnia aerea: ' + str(e)}), 500

@app.route('/airlines/<int:airline_id>/approve', methods=['OPTIONS'])
def handle_approve_airline_preflight(airline_id):
    response = jsonify({'message': 'preflight accepted'})
    return response, 200

@app.route('/airlines/<int:airline_id>/deny', methods=['PUT'])
def deny_airline(airline_id):
    try:
        airline = Airline.query.get(airline_id)
        if not airline:
            return jsonify({'error': 'Compagnia aerea non trovata'}), 404
            
        airline.requestStatus = 'denied'
        db.session.commit()
        
        return jsonify({
            'message': 'Compagnia aerea rifiutata con successo',
            'airline': {
                'id': airline.id,
                'name': airline.name,
                'requestStatus': airline.requestStatus
            }
        }), 200
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': 'Errore nel rifiuto della compagnia aerea: ' + str(e)}), 500

@app.route('/airlines/<int:airline_id>/deny', methods=['OPTIONS'])
def handle_deny_airline_preflight(airline_id):
    response = jsonify({'message': 'preflight accepted'})
    return response, 200

# Endpoint per compagnie aeree - Gestione aeroplani

@app.route('/airline/airplanes', methods=['GET'])
@jwt_required()
def get_airline_airplanes():
    try:
        # Ottieni l'email dall'identità del token JWT
        current_user_email = get_jwt_identity()
            
        # Verifica se è una compagnia aerea
        airline = Airline.query.filter_by(email=current_user_email).first()
        if not airline:
            return jsonify({'error': 'Accesso non autorizzato'}), 403
            
        # Verifica se la compagnia aerea è stata approvata
        if airline.requestStatus != 'accepted':
            return jsonify({'error': 'La tua richiesta di registrazione non è stata ancora approvata'}), 403
        
        # Recupera gli aeroplani della compagnia
        airplanes = Airplane.query.filter_by(idAirline=airline.id).all()
        
        airplanes_data = []
        for airplane in airplanes:
            airplanes_data.append({
                'registration': airplane.registration,
                'model': airplane.model,
                'hasWifi': airplane.hasWifi
            })
        
        return jsonify(airplanes_data), 200
    except Exception as e:
        return jsonify({'error': 'Errore nel recupero degli aeroplani: ' + str(e)}), 500

@app.route('/airline/airplanes', methods=['POST'])
@jwt_required()
def add_airline_airplane():
    try:
        # Ottieni l'email dall'identità del token JWT
        current_user_email = get_jwt_identity()
            
        # Verifica se è una compagnia aerea
        airline = Airline.query.filter_by(email=current_user_email).first()
        if not airline:
            return jsonify({'error': 'Accesso non autorizzato'}), 403
            
        # Verifica se la compagnia aerea è stata approvata
        if airline.requestStatus != 'accepted':
            return jsonify({'error': 'La tua richiesta di registrazione non è stata ancora approvata'}), 403
        
        data = request.get_json()
        
        # Validazione dei dati richiesti
        required_fields = ['registration', 'model', 'hasWifi']
        for field in required_fields:
            if field not in data:
                return jsonify({'error': f'Il campo {field} è obbligatorio'}), 400
        
        # Verifica se la registrazione esiste già
        if Airplane.query.filter_by(registration=data['registration']).first():
            return jsonify({'error': 'Registrazione aereo già esistente'}), 400
            
        # Creazione nuovo aereo
        new_airplane = Airplane(
            registration=data['registration'],
            model=data['model'],
            hasWifi=data['hasWifi'],
            idAirline=airline.id
        )
        
        # Salvataggio nel database
        db.session.add(new_airplane)
        db.session.commit()
        
        return jsonify({
            'message': 'Aereo aggiunto con successo',
            'airplane': {
                'registration': new_airplane.registration,
                'model': new_airplane.model,
                'hasWifi': new_airplane.hasWifi
            }
        }), 201
        
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': 'Errore nell\'aggiunta dell\'aereo: ' + str(e)}), 500

@app.route('/airline/airplanes/<string:registration>', methods=['PUT'])
@jwt_required()
def update_airline_airplane(registration):
    try:
        # Ottieni l'email dall'identità del token JWT
        current_user_email = get_jwt_identity()
            
        # Verifica se è una compagnia aerea
        airline = Airline.query.filter_by(email=current_user_email).first()
        if not airline:
            return jsonify({'error': 'Accesso non autorizzato'}), 403
            
        # Verifica se la compagnia aerea è stata approvata
        if airline.requestStatus != 'accepted':
            return jsonify({'error': 'La tua richiesta di registrazione non è stata ancora approvata'}), 403
        
        # Recupera l'aereo
        airplane = Airplane.query.filter_by(registration=registration).first()
        if not airplane:
            return jsonify({'error': 'Aereo non trovato'}), 404
            
        # Verifica che l'aereo appartenga alla compagnia aerea
        if airplane.idAirline != airline.id:
            return jsonify({'error': 'Non sei autorizzato a modificare questo aereo'}), 403
            
        data = request.get_json()
        
        # Aggiornamento dati
        if 'model' in data:
            airplane.model = data['model']
        if 'hasWifi' in data:
            airplane.hasWifi = data['hasWifi']
        
        db.session.commit()
        
        return jsonify({
            'message': 'Aereo aggiornato con successo',
            'airplane': {
                'registration': airplane.registration,
                'model': airplane.model,
                'hasWifi': airplane.hasWifi
            }
        }), 200
        
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': 'Errore nell\'aggiornamento dell\'aereo: ' + str(e)}), 500

@app.route('/airline/airplanes/<string:registration>', methods=['DELETE'])
@jwt_required()
def delete_airline_airplane(registration):
    try:
        # Ottieni l'email dall'identità del token JWT
        current_user_email = get_jwt_identity()
            
        # Verifica se è una compagnia aerea
        airline = Airline.query.filter_by(email=current_user_email).first()
        if not airline:
            return jsonify({'error': 'Accesso non autorizzato'}), 403
            
        # Verifica se la compagnia aerea è stata approvata
        if airline.requestStatus != 'accepted':
            return jsonify({'error': 'La tua richiesta di registrazione non è stata ancora approvata'}), 403
        
        # Recupera l'aereo
        airplane = Airplane.query.filter_by(registration=registration).first()
        if not airplane:
            return jsonify({'error': 'Aereo non trovato'}), 404
            
        # Verifica che l'aereo appartenga alla compagnia aerea
        if airplane.idAirline != airline.id:
            return jsonify({'error': 'Non sei autorizzato a eliminare questo aereo'}), 403
            
        # Verifica se ci sono voli associati a questo aereo
        flights = Flight.query.filter_by(idAirplane=registration).all()
        if flights:
            return jsonify({'error': 'Non è possibile eliminare l\'aereo perché ci sono voli associati ad esso'}), 400
            
        # Elimina l'aereo
        db.session.delete(airplane)
        db.session.commit()
        
        return jsonify({
            'message': 'Aereo eliminato con successo'
        }), 200
        
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': 'Errore nell\'eliminazione dell\'aereo: ' + str(e)}), 500

@app.route('/airline/airplanes', methods=['OPTIONS'])
def handle_airline_airplanes_preflight():
    response = jsonify({'message': 'preflight accepted'})
    return response, 200

@app.route('/airline/airplanes/<string:registration>', methods=['OPTIONS'])
def handle_airline_airplane_preflight(registration):
    response = jsonify({'message': 'preflight accepted'})
    return response, 200

# Endpoint per compagnie aeree - Gestione voli

@app.route('/airline/flights', methods=['GET'])
@jwt_required()
def get_airline_flights():
    try:
        # Ottieni l'email dall'identità del token JWT
        current_user_email = get_jwt_identity()
            
        # Verifica se è una compagnia aerea
        airline = Airline.query.filter_by(email=current_user_email).first()
        if not airline:
            return jsonify({'error': 'Accesso non autorizzato'}), 403
            
        # Verifica se la compagnia aerea è stata approvata
        if airline.requestStatus != 'accepted':
            return jsonify({'error': 'La tua richiesta di registrazione non è stata ancora approvata'}), 403
        
        # Recupera gli aeroplani della compagnia aerea
        airplanes = [a.registration for a in Airplane.query.filter_by(idAirline=airline.id).all()]
        
        # Recupera i voli che utilizzano gli aeroplani della compagnia
        flights = Flight.query.filter(Flight.idAirplane.in_(airplanes)).all()
        
        flights_data = []
        for flight in flights:
            # Recupera informazioni sulla rotta
            route = Route.query.get(flight.idRoute)
            departure_city = City.query.get(route.departureCity)
            arrival_city = City.query.get(route.arrivalCity)
            
            flights_data.append({
                'flightCode': flight.flightCode,
                'departureRealTime': flight.departureRealTime.isoformat(),
                'arrivalRealTime': flight.arrivalRealTime.isoformat(),
                'departureTime': flight.departureTime.isoformat() if flight.departureTime else None,
                'arrivalTime': flight.arrivalTime.isoformat() if flight.arrivalTime else None,
                'idRoute': flight.idRoute,
                'idAirplane': flight.idAirplane,
                'economyPrice': float(flight.economyPrice) if flight.economyPrice else None,
                'firstClassPrice': float(flight.firstClassPrice) if flight.firstClassPrice else None,
                'businessPrice': float(flight.businessPrice) if flight.businessPrice else None,
                'departureCity': departure_city.name,
                'arrivalCity': arrival_city.name
            })
        
        return jsonify(flights_data), 200
    except Exception as e:
        return jsonify({'error': 'Errore nel recupero dei voli: ' + str(e)}), 500

@app.route('/airline/flights', methods=['POST'])
@jwt_required()
def add_airline_flight():
    try:
        # Ottieni l'email dall'identità del token JWT
        current_user_email = get_jwt_identity()
        print(f"DEBUG - add_airline_flight: Email utente corrente: {current_user_email}")
            
        # Verifica se è una compagnia aerea
        airline = Airline.query.filter_by(email=current_user_email).first()
        if not airline:
            print(f"DEBUG - add_airline_flight: Nessuna compagnia aerea trovata con email: {current_user_email}")
            return jsonify({'error': 'Accesso non autorizzato'}), 403
            
        # Verifica se la compagnia aerea è stata approvata
        if airline.requestStatus != 'accepted':
            print(f"DEBUG - add_airline_flight: Compagnia aerea non approvata: {airline.name}, status: {airline.requestStatus}")
            return jsonify({'error': 'La tua richiesta di registrazione non è stata ancora approvata'}), 403
        
        data = request.get_json()
        print(f"DEBUG - add_airline_flight: Dati ricevuti: {data}")
        
        # Validazione dei dati richiesti
        required_fields = ['flightCode', 'departureRealTime', 'arrivalRealTime', 'idRoute', 'idAirplane', 'economyPrice']
        for field in required_fields:
            if field not in data:
                print(f"DEBUG - add_airline_flight: Campo mancante: {field}")
                return jsonify({'error': f'Il campo {field} è obbligatorio'}), 400
        
        # Verifica se il codice di volo esiste già
        if Flight.query.filter_by(flightCode=data['flightCode']).first():
            print(f"DEBUG - add_airline_flight: Codice di volo già esistente: {data['flightCode']}")
            return jsonify({'error': 'Codice di volo già esistente'}), 400
            
        # Verifica che l'aereo appartenga alla compagnia
        airplane = Airplane.query.filter_by(registration=data['idAirplane']).first()
        if not airplane:
            print(f"DEBUG - add_airline_flight: Aereo non trovato: {data['idAirplane']}")
            return jsonify({'error': 'Aereo non trovato o non appartenente alla compagnia'}), 400
        if airplane.idAirline != airline.id:
            print(f"DEBUG - add_airline_flight: Aereo non appartenente alla compagnia: {data['idAirplane']}, idAirline: {airplane.idAirline}, airline.id: {airline.id}")
            return jsonify({'error': 'Aereo non trovato o non appartenente alla compagnia'}), 400
        
        # Verifica che la rotta sia associata alla compagnia
        airline_route = AirlineRoute.query.filter_by(idAirline=airline.id, idRoute=data['idRoute']).first()
        if not airline_route:
            print(f"DEBUG - add_airline_flight: Rotta non associata alla compagnia. idAirline: {airline.id}, idRoute: {data['idRoute']}")
            return jsonify({'error': 'Questa rotta non è associata alla tua compagnia aerea. Aggiungi prima la rotta dalla scheda "Rotte".'}), 400
        
        try:
            # Verifica dei formati datetime
            print(f"DEBUG - add_airline_flight: Verifica formati datetime:")
            print(f"  departureRealTime: {data['departureRealTime']}, tipo: {type(data['departureRealTime'])}")
            print(f"  arrivalRealTime: {data['arrivalRealTime']}, tipo: {type(data['arrivalRealTime'])}")
            
            # Verifica dei formati numerici
            print(f"DEBUG - add_airline_flight: Verifica formati numerici:")
            print(f"  economyPrice: {data['economyPrice']}, tipo: {type(data['economyPrice'])}")
            if 'businessPrice' in data:
                print(f"  businessPrice: {data['businessPrice']}, tipo: {type(data['businessPrice'])}")
            if 'firstClassPrice' in data:
                print(f"  firstClassPrice: {data['firstClassPrice']}, tipo: {type(data['firstClassPrice'])}")
        except Exception as e:
            print(f"DEBUG - add_airline_flight: Errore nel parsing dei dati: {str(e)}")
            
        # Creazione nuovo volo
        print(f"DEBUG - add_airline_flight: Tentativo di creazione nuovo volo con i seguenti dati:")
        print(f"  flightCode: {data['flightCode']}")
        print(f"  departureRealTime: {data['departureRealTime']}")
        print(f"  arrivalRealTime: {data['arrivalRealTime']}")
        print(f"  idRoute: {data['idRoute']}")
        print(f"  idAirplane: {data['idAirplane']}")
        try:
            new_flight = Flight(
                flightCode=data['flightCode'],
                departureRealTime=data['departureRealTime'],
                arrivalRealTime=data['arrivalRealTime'],
                departureTime=data.get('departureTime'),
                arrivalTime=data.get('arrivalTime'),
                idRoute=data['idRoute'],
                idAirplane=data['idAirplane'],
                economyPrice=data['economyPrice'],
                firstClassPrice=data.get('firstClassPrice'),
                businessPrice=data.get('businessPrice')
            )
            
            # Salvataggio nel database
            db.session.add(new_flight)
            db.session.commit()
            print(f"DEBUG - add_airline_flight: Volo creato con successo")
            
            # NON aggiungiamo automaticamente extra al volo
            # La compagnia aerea dovrà scegliere quali extra associare
            # tramite l'interfaccia di gestione extra nella dashboard
            
            # Recupera informazioni sulla rotta per la risposta
            route = Route.query.get(new_flight.idRoute)
            departure_city = City.query.get(route.departureCity)
            arrival_city = City.query.get(route.arrivalCity)
            
            return jsonify({
                'message': 'Volo aggiunto con successo',
                'flight': {
                    'flightCode': new_flight.flightCode,
                    'departureRealTime': new_flight.departureRealTime.isoformat(),
                    'arrivalRealTime': new_flight.arrivalRealTime.isoformat(),
                    'departureTime': new_flight.departureTime.isoformat() if new_flight.departureTime else None,
                    'arrivalTime': new_flight.arrivalTime.isoformat() if new_flight.arrivalTime else None,
                    'idRoute': new_flight.idRoute,
                    'idAirplane': new_flight.idAirplane,
                    'economyPrice': float(new_flight.economyPrice) if new_flight.economyPrice else None,
                    'firstClassPrice': float(new_flight.firstClassPrice) if new_flight.firstClassPrice else None,
                    'businessPrice': float(new_flight.businessPrice) if new_flight.businessPrice else None,
                    'departureCity': departure_city.name,
                    'arrivalCity': arrival_city.name
                }
            }), 201
        except Exception as e:
            print(f"DEBUG - add_airline_flight: Errore nella creazione del volo: {str(e)}")
            raise e
            
    except Exception as e:
        db.session.rollback()
        print(f"DEBUG - add_airline_flight: Errore principale: {str(e)}")
        return jsonify({'error': 'Errore nell\'aggiunta del volo: ' + str(e)}), 500

@app.route('/airline/flights/<string:flight_code>', methods=['PUT'])
@jwt_required()
def update_airline_flight(flight_code):
    try:
        # Ottieni l'email dall'identità del token JWT
        current_user_email = get_jwt_identity()
            
        # Verifica se è una compagnia aerea
        airline = Airline.query.filter_by(email=current_user_email).first()
        if not airline:
            return jsonify({'error': 'Accesso non autorizzato'}), 403
            
        # Verifica se la compagnia aerea è stata approvata
        if airline.requestStatus != 'accepted':
            return jsonify({'error': 'La tua richiesta di registrazione non è stata ancora approvata'}), 403
        
        # Recupera il volo
        flight = Flight.query.filter_by(flightCode=flight_code).first()
        if not flight:
            return jsonify({'error': 'Volo non trovato'}), 404
            
        # Verifica che il volo appartenga alla compagnia
        airplane = Airplane.query.filter_by(registration=flight.idAirplane).first()
        if not airplane or airplane.idAirline != airline.id:
            return jsonify({'error': 'Non sei autorizzato a modificare questo volo'}), 403
            
        data = request.get_json()
        
        # Aggiornamento dati
        if 'departureRealTime' in data:
            flight.departureRealTime = data['departureRealTime']
        if 'arrivalRealTime' in data:
            flight.arrivalRealTime = data['arrivalRealTime']
        if 'departureTime' in data:
            flight.departureTime = data['departureTime']
        if 'arrivalTime' in data:
            flight.arrivalTime = data['arrivalTime']
        if 'idRoute' in data:
            # Verifica che la nuova rotta sia associata alla compagnia
            airline_route = AirlineRoute.query.filter_by(idAirline=airline.id, idRoute=data['idRoute']).first()
            if not airline_route:
                return jsonify({'error': 'Rotta non associata alla compagnia'}), 400
            flight.idRoute = data['idRoute']
        if 'idAirplane' in data:
            # Verifica che il nuovo aereo appartenga alla compagnia
            new_airplane = Airplane.query.filter_by(registration=data['idAirplane']).first()
            if not new_airplane or new_airplane.idAirline != airline.id:
                return jsonify({'error': 'Aereo non trovato o non appartenente alla compagnia'}), 400
            flight.idAirplane = data['idAirplane']
        if 'economyPrice' in data:
            flight.economyPrice = data['economyPrice']
        if 'firstClassPrice' in data:
            flight.firstClassPrice = data['firstClassPrice']
        if 'businessPrice' in data:
            flight.businessPrice = data['businessPrice']
        
        db.session.commit()
        
        # Recupera informazioni sulla rotta per la risposta
        route = Route.query.get(flight.idRoute)
        departure_city = City.query.get(route.departureCity)
        arrival_city = City.query.get(route.arrivalCity)
        
        return jsonify({
            'message': 'Volo aggiornato con successo',
            'flight': {
                'flightCode': flight.flightCode,
                'departureRealTime': flight.departureRealTime.isoformat(),
                'arrivalRealTime': flight.arrivalRealTime.isoformat(),
                'departureTime': flight.departureTime.isoformat() if flight.departureTime else None,
                'arrivalTime': flight.arrivalTime.isoformat() if flight.arrivalTime else None,
                'idRoute': flight.idRoute,
                'idAirplane': flight.idAirplane,
                'economyPrice': float(flight.economyPrice) if flight.economyPrice else None,
                'firstClassPrice': float(flight.firstClassPrice) if flight.firstClassPrice else None,
                'businessPrice': float(flight.businessPrice) if flight.businessPrice else None,
                'departureCity': departure_city.name,
                'arrivalCity': arrival_city.name
            }
        }), 200
        
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': 'Errore nell\'aggiornamento del volo: ' + str(e)}), 500

@app.route('/airline/flights/<string:flight_code>', methods=['DELETE'])
@jwt_required()
def delete_airline_flight(flight_code):
    try:
        # Ottieni l'email dall'identità del token JWT
        current_user_email = get_jwt_identity()
            
        # Verifica se è una compagnia aerea
        airline = Airline.query.filter_by(email=current_user_email).first()
        if not airline:
            return jsonify({'error': 'Accesso non autorizzato'}), 403
            
        # Verifica se la compagnia aerea è stata approvata
        if airline.requestStatus != 'accepted':
            return jsonify({'error': 'La tua richiesta di registrazione non è stata ancora approvata'}), 403
        
        # Recupera il volo
        flight = Flight.query.filter_by(flightCode=flight_code).first()
        if not flight:
            return jsonify({'error': 'Volo non trovato'}), 404
            
        # Verifica che il volo appartenga alla compagnia
        airplane = Airplane.query.filter_by(registration=flight.idAirplane).first()
        if not airplane or airplane.idAirline != airline.id:
            return jsonify({'error': 'Non sei autorizzato a eliminare questo volo'}), 403
            
        # Verifica se ci sono biglietti associati a questo volo
        tickets = Ticket.query.filter_by(idFlight=flight_code).all()
        if tickets:
            return jsonify({'error': 'Non è possibile eliminare il volo perché ci sono biglietti associati ad esso'}), 400
            
        # Elimina gli extra associati al volo
        FlightExtra.query.filter_by(idFlight=flight_code).delete()
            
        # Elimina il volo
        db.session.delete(flight)
        db.session.commit()
        
        return jsonify({
            'message': 'Volo eliminato con successo'
        }), 200
        
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': 'Errore nell\'eliminazione del volo: ' + str(e)}), 500

@app.route('/airline/flights', methods=['OPTIONS'])
def handle_airline_flights_preflight():
    response = jsonify({'message': 'preflight accepted'})
    return response, 200

@app.route('/airline/flights/<string:flight_code>', methods=['OPTIONS'])
def handle_airline_flight_preflight(flight_code):
    response = jsonify({'message': 'preflight accepted'})
    return response, 200

# Endpoint per compagnie aeree - Gestione rotte

@app.route('/airline/routes', methods=['GET'])
@jwt_required()
def get_airline_routes():
    try:
        # Ottieni l'email dall'identità del token JWT
        current_user_email = get_jwt_identity()
            
        # Verifica se è una compagnia aerea
        airline = Airline.query.filter_by(email=current_user_email).first()
        if not airline:
            return jsonify({'error': 'Accesso non autorizzato'}), 403
            
        # Verifica se la compagnia aerea è stata approvata
        if airline.requestStatus != 'accepted':
            return jsonify({'error': 'La tua richiesta di registrazione non è stata ancora approvata'}), 403
        
        # Recupera le rotte associate alla compagnia
        airline_routes = AirlineRoute.query.filter_by(idAirline=airline.id).all()
        
        routes_data = []
        for airline_route in airline_routes:
            route = Route.query.get(airline_route.idRoute)
            departure_city = City.query.get(route.departureCity)
            arrival_city = City.query.get(route.arrivalCity)
            
            routes_data.append({
                'id': airline_route.id,
                'idRoute': route.id,
                'departureCity': departure_city.name,
                'arrivalCity': arrival_city.name
            })
        
        return jsonify(routes_data), 200
    except Exception as e:
        return jsonify({'error': 'Errore nel recupero delle rotte: ' + str(e)}), 500

@app.route('/airline/routes', methods=['POST'])
@jwt_required()
def add_airline_route():
    try:
        # Ottieni l'email dall'identità del token JWT
        current_user_email = get_jwt_identity()
            
        # Verifica se è una compagnia aerea
        airline = Airline.query.filter_by(email=current_user_email).first()
        if not airline:
            return jsonify({'error': 'Accesso non autorizzato'}), 403
            
        # Verifica se la compagnia aerea è stata approvata
        if airline.requestStatus != 'accepted':
            return jsonify({'error': 'La tua richiesta di registrazione non è stata ancora approvata'}), 403
        
        data = request.get_json()
        
        # Validazione dei dati richiesti
        if 'idRoute' not in data and ('departureCityId' not in data or 'arrivalCityId' not in data):
            return jsonify({'error': 'Devi specificare o idRoute o entrambi departureCityId e arrivalCityId'}), 400
        
        # Logica per determinare o creare la rotta
        route_id = None
        
        # Caso 1: L'utente ha specificato l'ID di una rotta esistente
        if 'idRoute' in data and data['idRoute']:
            route_id = data['idRoute']
            route = Route.query.get(route_id)
            
            # Se la rotta non esiste, ma abbiamo i dati necessari, la creiamo
            if not route:
                if 'departureCityId' in data and 'arrivalCityId' in data:
                    print(f"Creazione nuova rotta con ID specifico: {route_id}")
                    new_route = Route(
                        id=route_id,
                        departureCity=data['departureCityId'],
                        arrivalCity=data['arrivalCityId']
                    )
                    db.session.add(new_route)
                    db.session.flush()  # Ottiene l'ID assegnato al nuovo record
                    print(f"Nuova rotta creata con ID: {new_route.id}")
                else:
                    return jsonify({'error': 'Rotta non trovata e mancano i dati per crearla'}), 404
        
        # Caso 2: L'utente ha specificato solo le città di partenza e arrivo
        elif 'departureCityId' in data and 'arrivalCityId' in data:
            # Verifica che le città esistano
            dep_city = City.query.get(data['departureCityId'])
            arr_city = City.query.get(data['arrivalCityId'])
            
            if not dep_city or not arr_city:
                return jsonify({'error': 'Città di partenza o arrivo non trovate'}), 404
            
            # Verifica se la rotta esiste già
            existing_route = Route.query.filter_by(
                departureCity=data['departureCityId'],
                arrivalCity=data['arrivalCityId']
            ).first()
            
            if existing_route:
                print(f"Rotta esistente trovata con ID: {existing_route.id}")
                route_id = existing_route.id
            else:
                # Crea una nuova rotta
                print("Creazione nuova rotta...")
                new_route = Route(
                    departureCity=data['departureCityId'],
                    arrivalCity=data['arrivalCityId']
                )
                db.session.add(new_route)
                db.session.flush()  # Ottiene l'ID assegnato al nuovo record
                route_id = new_route.id
                print(f"Nuova rotta creata con ID: {route_id}")
        else:
            return jsonify({'error': 'Dati insufficienti per creare o trovare una rotta'}), 400
        
        # Verifica che la rotta esista ora nel database
        route = Route.query.get(route_id)
        if not route:
            db.session.rollback()
            return jsonify({'error': 'Errore nella creazione o recupero della rotta'}), 500
            
        # Verifica se la rotta è già associata alla compagnia
        existing_airline_route = AirlineRoute.query.filter_by(idAirline=airline.id, idRoute=route_id).first()
        if existing_airline_route:
            return jsonify({'error': 'Questa rotta è già associata alla tua compagnia aerea'}), 400
            
        # Crea l'associazione tra compagnia e rotta
        new_airline_route = AirlineRoute(
            idAirline=airline.id,
            idRoute=route_id
        )
        
        db.session.add(new_airline_route)
        db.session.commit()
        
        # Recupera i dettagli per la risposta
        route = Route.query.get(route_id)
        departure_city = City.query.get(route.departureCity)
        arrival_city = City.query.get(route.arrivalCity)
        
        return jsonify({
            'message': 'Rotta associata con successo',
            'airlineRoute': {
                'id': new_airline_route.id,
                'idRoute': route_id,
                'departureCity': departure_city.name,
                'arrivalCity': arrival_city.name
            }
        }), 201
        
    except Exception as e:
        db.session.rollback()
        print(f"Errore in add_airline_route: {str(e)}")
        return jsonify({'error': 'Errore nell\'associazione della rotta: ' + str(e)}), 500

@app.route('/airline/routes/<int:airline_route_id>', methods=['DELETE'])
@jwt_required()
def delete_airline_route(airline_route_id):
    try:
        # Ottieni l'email dall'identità del token JWT
        current_user_email = get_jwt_identity()
            
        # Verifica se è una compagnia aerea
        airline = Airline.query.filter_by(email=current_user_email).first()
        if not airline:
            return jsonify({'error': 'Accesso non autorizzato'}), 403
            
        # Verifica se la compagnia aerea è stata approvata
        if airline.requestStatus != 'accepted':
            return jsonify({'error': 'La tua richiesta di registrazione non è stata ancora approvata'}), 403
        
        # Recupera l'associazione tra compagnia e rotta
        airline_route = AirlineRoute.query.get(airline_route_id)
        if not airline_route:
            return jsonify({'error': 'Associazione non trovata'}), 404
            
        # Verifica che l'associazione appartenga alla compagnia
        if airline_route.idAirline != airline.id:
            return jsonify({'error': 'Non sei autorizzato a eliminare questa associazione'}), 403
            
        # Verifica se ci sono voli associati a questa rotta
        route_id = airline_route.idRoute
        airplanes = [a.registration for a in Airplane.query.filter_by(idAirline=airline.id).all()]
        flights = Flight.query.filter(Flight.idRoute == route_id, Flight.idAirplane.in_(airplanes)).all()
        
        if flights:
            return jsonify({'error': 'Non è possibile eliminare l\'associazione perché ci sono voli che utilizzano questa rotta'}), 400
            
        # Elimina l'associazione
        db.session.delete(airline_route)
        db.session.commit()
        
        return jsonify({
            'message': 'Associazione eliminata con successo'
        }), 200
        
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': 'Errore nell\'eliminazione dell\'associazione: ' + str(e)}), 500

@app.route('/airline/routes', methods=['OPTIONS'])
def handle_airline_routes_preflight():
    response = jsonify({'message': 'preflight accepted'})
    return response, 200

@app.route('/airline/routes/<int:airline_route_id>', methods=['OPTIONS'])
def handle_airline_route_preflight(airline_route_id):
    response = jsonify({'message': 'preflight accepted'})
    return response, 200

# Endpoint per compagnie aeree - Gestione extra sui voli

@app.route('/airline/flights/<string:flight_code>/extras', methods=['GET'])
@jwt_required()
def get_flight_extras(flight_code):
    try:
        # Ottieni l'email dall'identità del token JWT
        current_user_email = get_jwt_identity()
            
        # Verifica se è una compagnia aerea
        airline = Airline.query.filter_by(email=current_user_email).first()
        if not airline:
            return jsonify({'error': 'Accesso non autorizzato'}), 403
            
        # Verifica se la compagnia aerea è stata approvata
        if airline.requestStatus != 'accepted':
            return jsonify({'error': 'La tua richiesta di registrazione non è stata ancora approvata'}), 403
        
        # Recupera il volo
        flight = Flight.query.filter_by(flightCode=flight_code).first()
        if not flight:
            return jsonify({'error': 'Volo non trovato'}), 404
            
        # Verifica che il volo appartenga alla compagnia
        airplane = Airplane.query.filter_by(registration=flight.idAirplane).first()
        if not airplane or airplane.idAirline != airline.id:
            return jsonify({'error': 'Non sei autorizzato a visualizzare gli extra di questo volo'}), 403
        
        # Recupera informazioni sulla rotta
        route = Route.query.get(flight.idRoute)
        if not route:
            return jsonify({'error': 'Rotta del volo non trovata'}), 500
            
        # Recupera gli aeroporti di partenza e arrivo
        departureCity = City.query.get(route.departureCity)
        arrivalCity = City.query.get(route.arrivalCity)
        
        # Recupera gli extra già associati al volo
        flight_extras_query = FlightExtra.query.filter_by(idFlight=flight_code).all()
        
        flight_extras_ids = [fe.idExtra for fe in flight_extras_query]
        flight_extras = Extra.query.filter(Extra.id.in_(flight_extras_ids)).all()
        
        # Prepara il DTO degli extra già associati al volo
        extras_data = []
        for extra in flight_extras:
            extras_data.append({
                'id': extra.id,
                'name': extra.name,
                'description': extra.description,
                'price': float(extra.price) if extra.price else None
            })
            
        # Recupera gli extra disponibili per il volo ma non ancora associati
        # Questi includono:
        # 1. Extra specifici del volo (come snack, priority boarding, selezione posto)
        # 2. Extra legati alla compagnia aerea (come bagaglio a mano extra)
        # Non includiamo extra legati agli aeroporti o al posto
        
        # Gli extra disponibili sono:
        # - Bagaglio a mano extra (compagnia)
        # - Priority boarding (volo)
        # - Snack a bordo (volo)
        # - Selezione del posto (volo)
        
        # Lista degli ID degli extra specifici per voli
        flight_specific_extra_ids = [4, 5, 6]  # Selezione posto, Priority boarding, Snack
        
        # Lista degli ID degli extra specifici per compagnie aeree
        airline_specific_extra_ids = [2]  # Bagaglio a mano extra
        
        # Combinare e trovare quelli che non sono già assegnati al volo
        available_extra_ids = flight_specific_extra_ids + airline_specific_extra_ids
        extras_to_show = [id for id in available_extra_ids if id not in flight_extras_ids]
        
        available_extras = Extra.query.filter(Extra.id.in_(extras_to_show)).all()
        
        # Prepara il DTO degli extra disponibili
        available_extras_data = []
        for extra in available_extras:
            available_extras_data.append({
                'id': extra.id,
                'name': extra.name,
                'description': extra.description,
                'price': float(extra.price) if extra.price else None
            })
        
        return jsonify({
            'flightExtras': extras_data,
            'availableExtras': available_extras_data
        }), 200
    except Exception as e:
        return jsonify({'error': 'Errore nel recupero degli extra: ' + str(e)}), 500

@app.route('/airline/flights/<string:flight_code>/extras', methods=['POST'])
@jwt_required()
def add_flight_extra(flight_code):
    try:
        # Ottieni l'email dall'identità del token JWT
        current_user_email = get_jwt_identity()
            
        # Verifica se è una compagnia aerea
        airline = Airline.query.filter_by(email=current_user_email).first()
        if not airline:
            return jsonify({'error': 'Accesso non autorizzato'}), 403
            
        # Verifica se la compagnia aerea è stata approvata
        if airline.requestStatus != 'accepted':
            return jsonify({'error': 'La tua richiesta di registrazione non è stata ancora approvata'}), 403
        
        # Recupera il volo
        flight = Flight.query.filter_by(flightCode=flight_code).first()
        if not flight:
            return jsonify({'error': 'Volo non trovato'}), 404
            
        # Verifica che il volo appartenga alla compagnia
        airplane = Airplane.query.filter_by(registration=flight.idAirplane).first()
        if not airplane or airplane.idAirline != airline.id:
            return jsonify({'error': 'Non sei autorizzato a aggiungere extra a questo volo'}), 403
            
        data = request.get_json()
        
        # Validazione dei dati richiesti
        if 'idExtra' not in data:
            return jsonify({'error': 'Il campo idExtra è obbligatorio'}), 400
            
        # Verifica che l'extra esista
        extra = Extra.query.get(data['idExtra'])
        if not extra:
            return jsonify({'error': 'Extra non trovato'}), 404
            
        # Verifica se l'extra è già associato al volo
        if FlightExtra.query.filter_by(idFlight=flight_code, idExtra=data['idExtra']).first():
            return jsonify({'error': 'Extra già associato al volo'}), 400
            
        # Crea l'associazione tra volo ed extra
        new_flight_extra = FlightExtra(
            idFlight=flight_code,
            idExtra=data['idExtra']
        )
        
        db.session.add(new_flight_extra)
        db.session.commit()
        
        return jsonify({
            'message': 'Extra aggiunto al volo con successo',
            'extra': {
                'id': extra.id,
                'name': extra.name,
                'description': extra.description,
                'price': float(extra.price) if extra.price else None
            }
        }), 201
        
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': 'Errore nell\'aggiunta dell\'extra: ' + str(e)}), 500

@app.route('/airline/flights/<string:flight_code>/extras/<int:extra_id>', methods=['DELETE'])
@jwt_required()
def delete_flight_extra(flight_code, extra_id):
    try:
        # Ottieni l'email dall'identità del token JWT
        current_user_email = get_jwt_identity()
            
        # Verifica se è una compagnia aerea
        airline = Airline.query.filter_by(email=current_user_email).first()
        if not airline:
            return jsonify({'error': 'Accesso non autorizzato'}), 403
            
        # Verifica se la compagnia aerea è stata approvata
        if airline.requestStatus != 'accepted':
            return jsonify({'error': 'La tua richiesta di registrazione non è stata ancora approvata'}), 403
        
        # Recupera il volo
        flight = Flight.query.filter_by(flightCode=flight_code).first()
        if not flight:
            return jsonify({'error': 'Volo non trovato'}), 404
            
        # Verifica che il volo appartenga alla compagnia
        airplane = Airplane.query.filter_by(registration=flight.idAirplane).first()
        if not airplane or airplane.idAirline != airline.id:
            return jsonify({'error': 'Non sei autorizzato a rimuovere extra da questo volo'}), 403
            
        # Recupera l'associazione tra volo ed extra
        flight_extra = FlightExtra.query.filter_by(idFlight=flight_code, idExtra=extra_id).first()
        if not flight_extra:
            return jsonify({'error': 'Extra non associato al volo'}), 404
            
        # Verifica se ci sono biglietti che hanno acquistato questo extra
        ticket_extras = TicketExtra.query.join(Ticket).filter(
            Ticket.idFlight == flight_code,
            TicketExtra.idExtra == extra_id
        ).all()
        
        if ticket_extras:
            return jsonify({'error': 'Non è possibile rimuovere l\'extra perché è stato acquistato da alcuni passeggeri'}), 400
            
        # Elimina l'associazione
        db.session.delete(flight_extra)
        db.session.commit()
        
        return jsonify({
            'message': 'Extra rimosso dal volo con successo'
        }), 200
        
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': 'Errore nella rimozione dell\'extra: ' + str(e)}), 500

@app.route('/airline/flights/<string:flight_code>/extras', methods=['OPTIONS'])
def handle_flight_extras_preflight(flight_code):
    response = jsonify({'message': 'preflight accepted'})
    return response, 200

@app.route('/airline/flights/<string:flight_code>/extras/<int:extra_id>', methods=['OPTIONS'])
def handle_flight_extra_preflight(flight_code, extra_id):
    response = jsonify({'message': 'preflight accepted'})
    return response, 200

# Endpoint per compagnie aeree - Statistiche e report

@app.route('/airline/statistics/flights', methods=['GET'])
@jwt_required()
def get_flight_statistics():
    try:
        # Ottieni l'email dall'identità del token JWT
        current_user_email = get_jwt_identity()
            
        # Verifica se è una compagnia aerea
        airline = Airline.query.filter_by(email=current_user_email).first()
        if not airline:
            return jsonify({'error': 'Accesso non autorizzato'}), 403
            
        # Verifica se la compagnia aerea è stata approvata
        if airline.requestStatus != 'accepted':
            return jsonify({'error': 'La tua richiesta di registrazione non è stata ancora approvata'}), 403
        
        # Recupera gli aeroplani della compagnia aerea
        airplanes = [a.registration for a in Airplane.query.filter_by(idAirline=airline.id).all()]
        
        # Recupera i voli che utilizzano gli aeroplani della compagnia
        flights = Flight.query.filter(Flight.idAirplane.in_(airplanes)).all()
        
        # Statistiche generali
        total_flights = len(flights)
        
        # Voli completati e futuri
        now = datetime.now()
        completed_flights = sum(1 for f in flights if f.arrivalRealTime < now)
        upcoming_flights = total_flights - completed_flights
        
        # Numero di biglietti venduti per volo
        tickets_by_flight = {}
        for flight in flights:
            tickets_count = Ticket.query.filter_by(idFlight=flight.flightCode).count()
            tickets_by_flight[flight.flightCode] = tickets_count
        
        # Rotte più popolari
        route_popularity = {}
        for flight in flights:
            route_id = flight.idRoute
            route = Route.query.get(route_id)
            departure_city = City.query.get(route.departureCity).name
            arrival_city = City.query.get(route.arrivalCity).name
            route_key = f"{departure_city} - {arrival_city}"
            tickets_count = tickets_by_flight[flight.flightCode]
            
            if route_key in route_popularity:
                route_popularity[route_key]['count'] += tickets_count
                route_popularity[route_key]['flights'] += 1
            else:
                route_popularity[route_key] = {
                    'count': tickets_count,
                    'flights': 1,
                    'departure': departure_city,
                    'arrival': arrival_city
                }
        
        # Converti in lista e ordina per popolarità
        popular_routes = sorted(
            [{'route': k, **v} for k, v in route_popularity.items()],
            key=lambda x: x['count'],
            reverse=True
        )
        
        # Statistiche per classi di viaggio
        economy_tickets = Ticket.query.filter_by(ticketClass='Economy').join(
            Flight, Ticket.idFlight == Flight.flightCode
        ).filter(Flight.idAirplane.in_(airplanes)).count()
        
        business_tickets = Ticket.query.filter_by(ticketClass='Business').join(
            Flight, Ticket.idFlight == Flight.flightCode
        ).filter(Flight.idAirplane.in_(airplanes)).count()
        
        first_class_tickets = Ticket.query.filter_by(ticketClass='First Class').join(
            Flight, Ticket.idFlight == Flight.flightCode
        ).filter(Flight.idAirplane.in_(airplanes)).count()
        
        total_tickets = economy_tickets + business_tickets + first_class_tickets
        
        return jsonify({
            'totalFlights': total_flights,
            'completedFlights': completed_flights,
            'upcomingFlights': upcoming_flights,
            'ticketsByFlight': tickets_by_flight,
            'popularRoutes': popular_routes,
            'ticketsByClass': {
                'economy': economy_tickets,
                'business': business_tickets,
                'firstClass': first_class_tickets,
                'total': total_tickets
            }
        }), 200
    except Exception as e:
        return jsonify({'error': 'Errore nel recupero delle statistiche: ' + str(e)}), 500

@app.route('/airline/statistics/revenue', methods=['GET'])
@jwt_required()
def get_revenue_report():
    try:
        # Ottieni l'email dall'identità del token JWT
        current_user_email = get_jwt_identity()
            
        # Verifica se è una compagnia aerea
        airline = Airline.query.filter_by(email=current_user_email).first()
        if not airline:
            return jsonify({'error': 'Accesso non autorizzato'}), 403
            
        # Verifica se la compagnia aerea è stata approvata
        if airline.requestStatus != 'accepted':
            return jsonify({'error': 'La tua richiesta di registrazione non è stata ancora approvata'}), 403
        
        # Recupera gli aeroplani della compagnia aerea
        airplanes = [a.registration for a in Airplane.query.filter_by(idAirline=airline.id).all()]
        
        # Recupera i voli che utilizzano gli aeroplani della compagnia
        flights = Flight.query.filter(Flight.idAirplane.in_(airplanes)).all()
        flight_codes = [f.flightCode for f in flights]
        
        # Calcola le entrate totali
        total_revenue = 0
        revenue_by_flight = {}
        revenue_by_class = {'economy': 0, 'business': 0, 'firstClass': 0}
        revenue_by_month = {}
        
        for flight in flights:
            flight_revenue = 0
            economy_tickets = Ticket.query.filter_by(idFlight=flight.flightCode, ticketClass='Economy').all()
            business_tickets = Ticket.query.filter_by(idFlight=flight.flightCode, ticketClass='Business').all()
            first_class_tickets = Ticket.query.filter_by(idFlight=flight.flightCode, ticketClass='First Class').all()
            
            # Calcola entrate per classe
            for ticket in economy_tickets:
                economy_price = float(flight.economyPrice) if flight.economyPrice else 0
                revenue_by_class['economy'] += economy_price
                flight_revenue += economy_price
                
                # Entrate per mese
                month_key = ticket.purchaseDate.strftime('%Y-%m')
                if month_key in revenue_by_month:
                    revenue_by_month[month_key] += economy_price
                else:
                    revenue_by_month[month_key] = economy_price
            
            for ticket in business_tickets:
                business_price = float(flight.businessPrice) if flight.businessPrice else 0
                revenue_by_class['business'] += business_price
                flight_revenue += business_price
                
                # Entrate per mese
                month_key = ticket.purchaseDate.strftime('%Y-%m')
                if month_key in revenue_by_month:
                    revenue_by_month[month_key] += business_price
                else:
                    revenue_by_month[month_key] = business_price
            
            for ticket in first_class_tickets:
                first_class_price = float(flight.firstClassPrice) if flight.firstClassPrice else 0
                revenue_by_class['firstClass'] += first_class_price
                flight_revenue += first_class_price
                
                # Entrate per mese
                month_key = ticket.purchaseDate.strftime('%Y-%m')
                if month_key in revenue_by_month:
                    revenue_by_month[month_key] += first_class_price
                else:
                    revenue_by_month[month_key] = first_class_price
            
            revenue_by_flight[flight.flightCode] = flight_revenue
            total_revenue += flight_revenue
        
        # Calcola le entrate dagli extra
        extra_revenue = 0
        extra_revenue_by_type = {}
        
        # Per ogni biglietto associato ai voli della compagnia
        tickets = Ticket.query.filter(Ticket.idFlight.in_(flight_codes)).all()
        for ticket in tickets:
            # Recupera gli extra acquistati con il biglietto
            ticket_extras = TicketExtra.query.filter_by(idTicket=ticket.id).all()
            for ticket_extra in ticket_extras:
                extra = Extra.query.get(ticket_extra.idExtra)
                extra_price = float(extra.price) if extra.price else 0
                extra_revenue += extra_price
                
                # Entrate per tipo di extra
                if extra.name in extra_revenue_by_type:
                    extra_revenue_by_type[extra.name] += extra_price
                else:
                    extra_revenue_by_type[extra.name] = extra_price
                
                # Entrate per mese
                month_key = ticket.purchaseDate.strftime('%Y-%m')
                if month_key in revenue_by_month:
                    revenue_by_month[month_key] += extra_price
                else:
                    revenue_by_month[month_key] = extra_price
        
        # Converti revenue_by_month in una lista ordinata
        monthly_revenue = [
            {'month': k, 'revenue': v} for k, v in revenue_by_month.items()
        ]
        monthly_revenue.sort(key=lambda x: x['month'])
        
        return jsonify({
            'totalRevenue': total_revenue + extra_revenue,
            'ticketRevenue': total_revenue,
            'extraRevenue': extra_revenue,
            'revenueByFlight': revenue_by_flight,
            'revenueByClass': revenue_by_class,
            'revenueByExtraType': extra_revenue_by_type,
            'monthlyRevenue': monthly_revenue
        }), 200
    except Exception as e:
        return jsonify({'error': 'Errore nel recupero del report delle entrate: ' + str(e)}), 500

@app.route('/airline/statistics/flights', methods=['OPTIONS'])
def handle_flight_statistics_preflight():
    response = jsonify({'message': 'preflight accepted'})
    return response, 200

@app.route('/airline/statistics/revenue', methods=['OPTIONS'])
def handle_revenue_report_preflight():
    response = jsonify({'message': 'preflight accepted'})
    return response, 200

@app.route('/cities', methods=['GET'])
def get_cities():
    try:
        # Recupera tutte le città
        cities = City.query.all()
        
        cities_data = []
        for city in cities:
            cities_data.append({
                'id': city.id,
                'name': city.name,
                'code': '' # Nel database non abbiamo un codice per le città, quindi lasciamo vuoto
            })
        
        return jsonify(cities_data), 200
    except Exception as e:
        return jsonify({'error': 'Errore nel recupero delle città: ' + str(e)}), 500

@app.route('/cities', methods=['OPTIONS'])
def handle_cities_preflight():
    response = jsonify({'message': 'preflight accepted'})
    return response, 200

@app.route('/airline/routes/<int:route_id>/previous-flight-code', methods=['GET'])
@jwt_required()
def get_previous_flight_code(route_id):
    try:
        # Ottieni l'email dall'identità del token JWT
        current_user_email = get_jwt_identity()
        print(f"Email utente corrente: {current_user_email}")
            
        # Verifica se è una compagnia aerea
        airline = Airline.query.filter_by(email=current_user_email).first()
        if not airline:
            print(f"Nessuna compagnia aerea trovata con email: {current_user_email}")
            return jsonify({'error': 'Accesso non autorizzato'}), 403
            
        # Verifica se la compagnia aerea è stata approvata
        if airline.requestStatus != 'accepted':
            print(f"Compagnia aerea non approvata: {airline.name}, status: {airline.requestStatus}")
            return jsonify({'error': 'La tua richiesta di registrazione non è stata ancora approvata'}), 403
        
        # Log per debug
        print(f"Compagnia aerea: ID={airline.id}, Nome={airline.name}, IATA={airline.iataCode}")
        
        # Recupera gli aeroplani della compagnia aerea
        airplanes = [a.registration for a in Airplane.query.filter_by(idAirline=airline.id).all()]
        print(f"Aeroplani della compagnia: {airplanes}")
        
        # Cerca voli esistenti per questa rotta e questa compagnia aerea
        flights = Flight.query.filter(
            Flight.idRoute == route_id,
            Flight.idAirplane.in_(airplanes)
        ).order_by(Flight.flightCode.desc()).limit(1).all()
        
        if flights:
            # Estrai il codice del volo
            last_flight_code = flights[0].flightCode
            
            # Il codice IATA della compagnia aerea
            iata_code = airline.iataCode
            print(f"Ultimo codice volo trovato: {last_flight_code}")
            print(f"Codice IATA: {iata_code}")
            
            # Estrai la parte numerica dopo il codice IATA
            numeric_part = last_flight_code[len(iata_code):]
            print(f"Parte numerica estratta: {numeric_part}")
            
            # Verifica se la parte numerica è tutta numerica
            if numeric_part.isdigit():
                # Incrementa di 1 e mantieni lo stesso numero di cifre
                new_numeric_value = int(numeric_part) + 1
                # Verifica che non superi 9999 (massimo 4 cifre)
                if new_numeric_value > 9999:
                    new_numeric_value = 1  # Riparte da 1 se supera 9999
                # Mantieni lo stesso numero di cifre con padding di zeri
                new_numeric_part = str(new_numeric_value).zfill(min(len(numeric_part), 4))
                suggested_code = new_numeric_part
            else:
                # Se non è numerica, suggeriamo di iniziare da 1
                suggested_code = '1'
            
            print(f"Codice suggerito: {suggested_code}")
            return jsonify({
                'lastFlightCode': last_flight_code,
                'suggestedCode': suggested_code,
                'airlinePrefix': iata_code
            }), 200
        else:
            # Nessun volo precedente, restituisci solo il prefisso della compagnia aerea
            print(f"Nessun volo trovato per questa rotta. Prefisso IATA: {airline.iataCode}")
            return jsonify({
                'lastFlightCode': None,
                'suggestedCode': '1',  # Suggerisci di iniziare da 1
                'airlinePrefix': airline.iataCode
            }), 200
    except Exception as e:
        print(f"Errore in get_previous_flight_code: {str(e)}")
        return jsonify({'error': 'Errore nel recupero del codice volo precedente: ' + str(e)}), 500

@app.route('/airline/routes/<int:route_id>/previous-flight-code', methods=['OPTIONS'])
def handle_previous_flight_code_preflight(route_id):
    response = jsonify({'message': 'preflight accepted'})
    return response, 200

# Nuovi endpoint pubblici per l'app web

@app.route('/public/flights', methods=['GET'])
def get_public_flights():
    try:
        # Recupera i parametri di filtro dalla query string (opzionali)
        departure_city = request.args.get('departureCity')
        arrival_city = request.args.get('arrivalCity')
        min_price = request.args.get('minPrice')
        max_price = request.args.get('maxPrice')
        airline_code = request.args.get('airlineCode')
        
        # Query di base per i voli
        query = db.session.query(Flight)
        
        # Applica i filtri se forniti
        if departure_city or arrival_city:
            query = query.join(Route, Flight.idRoute == Route.id)
            
            if departure_city:
                query = query.join(City, Route.departureCity == City.id).filter(City.name.ilike(f'%{departure_city}%'))
                
            if arrival_city:
                query = query.join(City, Route.arrivalCity == City.id, aliased=True).filter(City.name.ilike(f'%{arrival_city}%'))
        
        if min_price:
            query = query.filter(Flight.economyPrice >= min_price)
            
        if max_price:
            query = query.filter(Flight.economyPrice <= max_price)
            
        if airline_code:
            # Ottiene gli aeroplani dell'airline con il codice specificato
            airline = Airline.query.filter_by(iataCode=airline_code).first()
            if airline:
                airplanes = [a.registration for a in Airplane.query.filter_by(idAirline=airline.id).all()]
                query = query.filter(Flight.idAirplane.in_(airplanes))
            else:
                # Se l'airline non esiste, restituisce una lista vuota
                return jsonify([]), 200
                
        # Esegue la query
        flights = query.all()
        
        flights_data = []
        for flight in flights:
            # Recupera informazioni sulla rotta
            route = Route.query.get(flight.idRoute)
            departure_city = City.query.get(route.departureCity)
            arrival_city = City.query.get(route.arrivalCity)
            
            # Recupera informazioni sull'aereo e sulla compagnia aerea
            airplane = Airplane.query.filter_by(registration=flight.idAirplane).first()
            airline = None
            if airplane:
                airline = Airline.query.get(airplane.idAirline)
            
            flights_data.append({
                'flightCode': flight.flightCode,
                'departureRealTime': flight.departureRealTime.isoformat(),
                'arrivalRealTime': flight.arrivalRealTime.isoformat(),
                'departureTime': flight.departureTime.isoformat() if flight.departureTime else None,
                'arrivalTime': flight.arrivalTime.isoformat() if flight.arrivalTime else None,
                'departureCity': departure_city.name,
                'arrivalCity': arrival_city.name,
                'economyPrice': float(flight.economyPrice) if flight.economyPrice else None,
                'firstClassPrice': float(flight.firstClassPrice) if flight.firstClassPrice else None,
                'businessPrice': float(flight.businessPrice) if flight.businessPrice else None,
                'airline': {
                    'name': airline.name if airline else 'Sconosciuta',
                    'iataCode': airline.iataCode if airline else 'XX'
                } if airline else None
            })
        
        return jsonify(flights_data), 200
    except Exception as e:
        return jsonify({'error': 'Errore nel recupero dei voli: ' + str(e)}), 500

@app.route('/public/airlines', methods=['GET'])
def get_public_airlines():
    try:
        # Recupera solo le compagnie aeree approvate
        airlines = Airline.query.filter_by(requestStatus='accepted').all()
        
        airlines_data = []
        for airline in airlines:
            airlines_data.append({
                'id': airline.id,
                'name': airline.name,
                'iataCode': airline.iataCode,
                'country': airline.country
            })
        
        return jsonify(airlines_data), 200
    except Exception as e:
        return jsonify({'error': 'Errore nel recupero delle compagnie aeree: ' + str(e)}), 500

# Endpoint per la gestione degli extra
@app.route('/airline/extras', methods=['GET'])
@jwt_required()
def get_extras():
    try:
        # Ottieni l'email dall'identità del token JWT
        current_user_email = get_jwt_identity()
            
        # Verifica se è una compagnia aerea
        airline = Airline.query.filter_by(email=current_user_email).first()
        if not airline:
            return jsonify({'error': 'Accesso non autorizzato'}), 403
            
        # Verifica se la compagnia aerea è stata approvata
        if airline.requestStatus != 'accepted':
            return jsonify({'error': 'La tua richiesta di registrazione non è stata ancora approvata'}), 403
        
        # Query per trovare tutti gli extra con i loro prezzi (se associati alla compagnia)
        all_extras_with_prices = db.session.query(
            Extra, AirlineExtra.price
        ).outerjoin(
            AirlineExtra, db.and_(
                Extra.id == AirlineExtra.idExtra,
                AirlineExtra.idAirline == airline.id
            )
        ).all()
        
        # Dividiamo gli extra in due liste: associati e disponibili
        associated_extras = []
        available_extras = []
        
        for extra, price in all_extras_with_prices:
            extra_data = {
                'id': extra.id,
                'name': extra.name,
                'description': extra.description,
                'type': extra.type
            }
            
            if price is not None:
                # Extra associato alla compagnia aerea
                extra_data['price'] = float(price)
                associated_extras.append(extra_data)
            else:
                # Extra disponibile ma non associato
                available_extras.append(extra_data)
        
        return jsonify({
            'associatedExtras': associated_extras,
            'availableExtras': available_extras
        }), 200
    except Exception as e:
        return jsonify({'error': 'Errore nel recupero degli extra: ' + str(e)}), 500

@app.route('/airline/extras', methods=['POST'])
@jwt_required()
def add_extra():
    try:
        # Ottieni l'email dall'identità del token JWT
        current_user_email = get_jwt_identity()
            
        # Verifica se è una compagnia aerea
        airline = Airline.query.filter_by(email=current_user_email).first()
        if not airline:
            return jsonify({'error': 'Accesso non autorizzato'}), 403
            
        # Verifica se la compagnia aerea è stata approvata
        if airline.requestStatus != 'accepted':
            return jsonify({'error': 'La tua richiesta di registrazione non è stata ancora approvata'}), 403
        
        data = request.get_json()
        
        # Validazione dei dati richiesti
        required_fields = ['name', 'price']
        for field in required_fields:
            if field not in data:
                return jsonify({'error': f'Il campo {field} è obbligatorio'}), 400
                
        # Se non è specificato, impostiamo il tipo di extra come 'airline' di default
        extra_type = data.get('type', 'airline')
                
        # Creazione di un nuovo extra
        new_extra = Extra(
            name=data['name'],
            description=data.get('description', ''),
            type=extra_type
        )
        
        db.session.add(new_extra)
        db.session.flush()  # Per ottenere l'ID dell'extra prima del commit
        
        # Creiamo l'associazione tra l'extra e la compagnia aerea con il prezzo
        airline_extra = AirlineExtra(
            idAirline=airline.id,
            idExtra=new_extra.id,
            price=data['price']
        )
        
        db.session.add(airline_extra)
        db.session.commit()
        
        return jsonify({
            'message': 'Extra aggiunto con successo',
            'extra': {
                'id': new_extra.id,
                'name': new_extra.name,
                'description': new_extra.description,
                'type': new_extra.type,
                'price': float(airline_extra.price)
            }
        }), 201
        
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': 'Errore nell\'aggiunta dell\'extra: ' + str(e)}), 500

@app.route('/airline/extras/<int:extra_id>', methods=['PUT'])
@jwt_required()
def update_extra(extra_id):
    try:
        # Ottieni l'email dall'identità del token JWT
        current_user_email = get_jwt_identity()
            
        # Verifica se è una compagnia aerea
        airline = Airline.query.filter_by(email=current_user_email).first()
        if not airline:
            return jsonify({'error': 'Accesso non autorizzato'}), 403
            
        # Verifica se la compagnia aerea è stata approvata
        if airline.requestStatus != 'accepted':
            return jsonify({'error': 'La tua richiesta di registrazione non è stata ancora approvata'}), 403
        
        # Recupera l'extra
        extra = Extra.query.get(extra_id)
        if not extra:
            return jsonify({'error': 'Extra non trovato'}), 404
            
        data = request.get_json()
        
        # Aggiorna i dati dell'extra
        if 'name' in data:
            extra.name = data['name']
        if 'description' in data:
            extra.description = data['description']
        if 'type' in data:
            extra.type = data['type']
        
        # Aggiorna o crea l'associazione con il prezzo
        if 'price' in data:
            # Cerca l'associazione esistente
            airline_extra = AirlineExtra.query.filter_by(
                idAirline=airline.id, 
                idExtra=extra_id
            ).first()
            
            if airline_extra:
                # Aggiorna il prezzo esistente
                airline_extra.price = data['price']
            else:
                # Crea una nuova associazione con il prezzo
                airline_extra = AirlineExtra(
                    idAirline=airline.id,
                    idExtra=extra_id,
                    price=data['price']
                )
                db.session.add(airline_extra)
        
        db.session.commit()
        
        # Recupera il prezzo aggiornato
        updated_price = None
        airline_extra = AirlineExtra.query.filter_by(
            idAirline=airline.id, 
            idExtra=extra_id
        ).first()
        if airline_extra:
            updated_price = float(airline_extra.price)
        
        return jsonify({
            'message': 'Extra aggiornato con successo',
            'extra': {
                'id': extra.id,
                'name': extra.name,
                'description': extra.description,
                'type': extra.type,
                'price': updated_price
            }
        }), 200
        
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': 'Errore nell\'aggiornamento dell\'extra: ' + str(e)}), 500

@app.route('/airline/extras/<int:extra_id>', methods=['DELETE'])
@jwt_required()
def delete_extra(extra_id):
    try:
        # Ottieni l'email dall'identità del token JWT
        current_user_email = get_jwt_identity()
            
        # Verifica se è una compagnia aerea
        airline = Airline.query.filter_by(email=current_user_email).first()
        if not airline:
            return jsonify({'error': 'Accesso non autorizzato'}), 403
            
        # Verifica se la compagnia aerea è stata approvata
        if airline.requestStatus != 'accepted':
            return jsonify({'error': 'La tua richiesta di registrazione non è stata ancora approvata'}), 403
        
        # Recupera l'extra
        extra = Extra.query.get(extra_id)
        if not extra:
            return jsonify({'error': 'Extra non trovato'}), 404
            
        # Verifica se ci sono voli o biglietti che usano questo extra
        flight_extras = FlightExtra.query.filter_by(idExtra=extra_id).all()
        ticket_extras = TicketExtra.query.filter_by(idExtra=extra_id).all()
        
        if flight_extras or ticket_extras:
            return jsonify({'error': 'Non è possibile eliminare l\'extra perché è utilizzato da voli o biglietti'}), 400
            
        # Elimina l'associazione con la compagnia aerea
        AirlineExtra.query.filter_by(idAirline=airline.id, idExtra=extra_id).delete()
        
        # Verifica se questo extra è usato da altre compagnie aeree
        other_airline_extras = AirlineExtra.query.filter_by(idExtra=extra_id).first()
        
        # Se non ci sono altri utilizzi, possiamo eliminare l'extra
        if not other_airline_extras:
            db.session.delete(extra)
        
        db.session.commit()
        
        return jsonify({
            'message': 'Extra eliminato con successo'
        }), 200
        
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': 'Errore nell\'eliminazione dell\'extra: ' + str(e)}), 500
        
@app.route('/airline/extras', methods=['OPTIONS'])
def handle_extras_preflight():
    response = jsonify({'message': 'preflight accepted'})
    return response, 200

@app.route('/airline/extras/<int:extra_id>', methods=['OPTIONS'])
def handle_extra_preflight(extra_id):
    response = jsonify({'message': 'preflight accepted'})
    return response, 200

@app.route('/airline/extras/<int:extra_id>/price', methods=['PUT'])
@jwt_required()
def update_extra_price(extra_id):
    try:
        # Ottieni l'email dall'identità del token JWT
        current_user_email = get_jwt_identity()
            
        # Verifica se è una compagnia aerea
        airline = Airline.query.filter_by(email=current_user_email).first()
        if not airline:
            return jsonify({'error': 'Accesso non autorizzato'}), 403
            
        # Verifica se la compagnia aerea è stata approvata
        if airline.requestStatus != 'accepted':
            return jsonify({'error': 'La tua richiesta di registrazione non è stata ancora approvata'}), 403
        
        data = request.get_json()
        
        # Validazione dei dati richiesti
        if 'price' not in data:
            return jsonify({'error': 'Il campo price è obbligatorio'}), 400
        
        # Recupera l'extra
        extra = Extra.query.get(extra_id)
        if not extra:
            return jsonify({'error': 'Extra non trovato'}), 404
            
        # Cerca l'associazione esistente
        airline_extra = AirlineExtra.query.filter_by(
            idAirline=airline.id, 
            idExtra=extra_id
        ).first()
        
        if airline_extra:
            # Aggiorna il prezzo esistente
            airline_extra.price = data['price']
        else:
            # Crea una nuova associazione con il prezzo
            airline_extra = AirlineExtra(
                idAirline=airline.id,
                idExtra=extra_id,
                price=data['price']
            )
            db.session.add(airline_extra)
        
        db.session.commit()
        
        return jsonify({
            'message': 'Prezzo dell\'extra aggiornato con successo',
            'extra': {
                'id': extra.id,
                'name': extra.name,
                'description': extra.description,
                'type': extra.type,
                'price': float(airline_extra.price)
            }
        }), 200
        
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': 'Errore nell\'aggiornamento del prezzo dell\'extra: ' + str(e)}), 500

@app.route('/airline/extras/<int:extra_id>/price', methods=['OPTIONS'])
def handle_extra_price_preflight(extra_id):
    response = jsonify({'message': 'preflight accepted'})
    return response, 200

@app.route('/airline/extras/associate/<int:extra_id>', methods=['POST'])
@jwt_required()
def associate_extra(extra_id):
    try:
        # Ottieni l'email dall'identità del token JWT
        current_user_email = get_jwt_identity()
            
        # Verifica se è una compagnia aerea
        airline = Airline.query.filter_by(email=current_user_email).first()
        if not airline:
            return jsonify({'error': 'Accesso non autorizzato'}), 403
            
        # Verifica se la compagnia aerea è stata approvata
        if airline.requestStatus != 'accepted':
            return jsonify({'error': 'La tua richiesta di registrazione non è stata ancora approvata'}), 403
        
        data = request.get_json()
        
        # Validazione del prezzo
        if 'price' not in data:
            return jsonify({'error': 'Il campo price è obbligatorio'}), 400
        
        # Recupera l'extra
        extra = Extra.query.get(extra_id)
        if not extra:
            return jsonify({'error': 'Extra non trovato'}), 404
            
        # Verifica se l'extra è già associato alla compagnia aerea
        existing_association = AirlineExtra.query.filter_by(
            idAirline=airline.id, 
            idExtra=extra_id
        ).first()
        
        if existing_association:
            return jsonify({'error': 'Questo extra è già associato alla tua compagnia aerea'}), 400
            
        # Crea l'associazione
        airline_extra = AirlineExtra(
            idAirline=airline.id,
            idExtra=extra_id,
            price=data['price']
        )
        
        db.session.add(airline_extra)
        db.session.commit()
        
        return jsonify({
            'message': 'Extra associato con successo',
            'extra': {
                'id': extra.id,
                'name': extra.name,
                'description': extra.description,
                'type': extra.type,
                'price': float(airline_extra.price)
            }
        }), 201
        
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': 'Errore nell\'associazione dell\'extra: ' + str(e)}), 500

@app.route('/airline/extras/dissociate/<int:extra_id>', methods=['DELETE'])
@jwt_required()
def dissociate_extra(extra_id):
    try:
        # Ottieni l'email dall'identità del token JWT
        current_user_email = get_jwt_identity()
            
        # Verifica se è una compagnia aerea
        airline = Airline.query.filter_by(email=current_user_email).first()
        if not airline:
            return jsonify({'error': 'Accesso non autorizzato'}), 403
            
        # Verifica se la compagnia aerea è stata approvata
        if airline.requestStatus != 'accepted':
            return jsonify({'error': 'La tua richiesta di registrazione non è stata ancora approvata'}), 403
        
        # Recupera l'associazione
        airline_extra = AirlineExtra.query.filter_by(
            idAirline=airline.id, 
            idExtra=extra_id
        ).first()
        
        if not airline_extra:
            return jsonify({'error': 'Questo extra non è associato alla tua compagnia aerea'}), 404
            
        # Verifica se è utilizzato in voli o biglietti
        flight_extras = FlightExtra.query.join(
            Flight, FlightExtra.idFlight == Flight.flightCode
        ).join(
            Airplane, Flight.idAirplane == Airplane.registration
        ).filter(
            FlightExtra.idExtra == extra_id,
            Airplane.idAirline == airline.id
        ).all()
        
        if flight_extras:
            return jsonify({'error': 'Non è possibile dissociare questo extra perché è utilizzato in alcuni voli'}), 400
            
        # Elimina l'associazione
        db.session.delete(airline_extra)
        db.session.commit()
        
        return jsonify({
            'message': 'Extra dissociato con successo'
        }), 200
        
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': 'Errore nella dissociazione dell\'extra: ' + str(e)}), 500

@app.route('/airline/extras/associate/<int:extra_id>', methods=['OPTIONS'])
def handle_associate_extra_preflight(extra_id):
    response = jsonify({'message': 'preflight accepted'})
    return response, 200

@app.route('/airline/extras/dissociate/<int:extra_id>', methods=['OPTIONS'])
def handle_dissociate_extra_preflight(extra_id):
    response = jsonify({'message': 'preflight accepted'})
    return response, 200

# Endpoint per ottenere gli extra degli aeroporti
@app.route('/airport/extras', methods=['GET'])
def get_airport_extras():
    try:
        # Recupera tutti gli extra di tipo 'airport'
        airport_extras = db.session.query(
            Extra, AirportExtra.price
        ).join(
            AirportExtra, Extra.id == AirportExtra.idExtra
        ).filter(
            Extra.type == 'airport'
        ).all()
        
        extras_data = []
        for extra, price in airport_extras:
            extra_data = {
                'id': extra.id,
                'name': extra.name,
                'description': extra.description,
                'type': extra.type,
                'price': float(price) if price else None
            }
            extras_data.append(extra_data)
        
        return jsonify(extras_data), 200
    except Exception as e:
        return jsonify({'error': 'Errore nel recupero degli extra aeroportuali: ' + str(e)}), 500

@app.route('/airport/extras', methods=['OPTIONS'])
def handle_airport_extras_preflight():
    response = jsonify({'message': 'preflight accepted'})
    return response, 200

# Endpoint per ottenere tutti gli aeroporti
@app.route('/airports', methods=['GET'])
def get_airports():
    try:
        airports = db.session.query(
            Airport, City.name.label('city_name')
        ).join(
            City, Airport.idCity == City.id
        ).all()
        
        airports_data = []
        for airport, city_name in airports:
            airport_data = {
                'id': airport.id,
                'name': airport.name,
                'idCity': airport.idCity,
                'cityName': city_name
            }
            airports_data.append(airport_data)
            
        return jsonify(airports_data), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/airports', methods=['OPTIONS'])
def handle_airports_preflight():
    response = jsonify({'message': 'preflight accepted'})
    return response, 200

# Endpoint per aggiungere un nuovo aeroporto
@app.route('/airports', methods=['POST'])
def add_airport():
    try:
        data = request.get_json()
        
        # Verifica se la città esiste
        city = City.query.get(data['idCity'])
        if not city:
            return jsonify({'error': 'La città specificata non esiste'}), 404
            
        # Crea il nuovo aeroporto
        new_airport = Airport(
            name=data['name'],
            idCity=data['idCity']
        )
        
        db.session.add(new_airport)
        db.session.commit()
        
        return jsonify({
            'id': new_airport.id,
            'name': new_airport.name,
            'idCity': new_airport.idCity,
            'cityName': city.name
        }), 201
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': str(e)}), 500

# Endpoint per ottenere gli aeroporti di una specifica città
@app.route('/cities/<int:city_id>/airports', methods=['GET'])
def get_city_airports(city_id):
    try:
        # Verifica se la città esiste
        city = City.query.get(city_id)
        if not city:
            return jsonify({'error': 'La città specificata non esiste'}), 404
            
        airports = Airport.query.filter_by(idCity=city_id).all()
        
        airports_data = []
        for airport in airports:
            airport_data = {
                'id': airport.id,
                'name': airport.name,
                'idCity': airport.idCity,
                'cityName': city.name
            }
            airports_data.append(airport_data)
            
        return jsonify(airports_data), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/cities/<int:city_id>/airports', methods=['OPTIONS'])
def handle_city_airports_preflight(city_id):
    response = jsonify({'message': 'preflight accepted'})
    return response, 200

# Endpoint per aggiungere una nuova città
@app.route('/cities', methods=['POST'])
def add_city():
    try:
        data = request.get_json()
        
        # Verifica se la città esiste già
        existing_city = City.query.filter_by(name=data['name']).first()
        if existing_city:
            return jsonify({'error': 'Una città con questo nome esiste già'}), 400
            
        # Crea la nuova città
        new_city = City(name=data['name'])
        
        db.session.add(new_city)
        db.session.commit()
        
        return jsonify({
            'id': new_city.id,
            'name': new_city.name
        }), 201
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': str(e)}), 500

# Endpoint per ottenere gli extra di un aeroporto specifico
@app.route('/airports/<int:airport_id>/extras', methods=['GET'])
def get_airport_specific_extras(airport_id):
    try:
        # Verifica se l'aeroporto esiste
        airport = Airport.query.get(airport_id)
        if not airport:
            return jsonify({'error': 'L\'aeroporto specificato non esiste'}), 404
            
        # Recupera tutti gli extra associati all'aeroporto
        airport_extras = db.session.query(
            Extra, AirportExtra.price
        ).join(
            AirportExtra, Extra.id == AirportExtra.idExtra
        ).filter(
            AirportExtra.idAirport == airport_id
        ).all()
        
        extras_data = []
        for extra, price in airport_extras:
            extra_data = {
                'id': extra.id,
                'name': extra.name,
                'description': extra.description,
                'type': extra.type,
                'price': float(price) if price else None
            }
            extras_data.append(extra_data)
            
        return jsonify(extras_data), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/airports/<int:airport_id>/extras', methods=['OPTIONS'])
def handle_airport_specific_extras_preflight(airport_id):
    response = jsonify({'message': 'preflight accepted'})
    return response, 200

# Endpoint per aggiungere un extra a un aeroporto
@app.route('/airports/<int:airport_id>/extras', methods=['POST'])
def add_airport_extra(airport_id):
    try:
        data = request.get_json()
        
        # Verifica se l'aeroporto esiste
        airport = Airport.query.get(airport_id)
        if not airport:
            return jsonify({'error': 'L\'aeroporto specificato non esiste'}), 404
            
        # Verifica se l'extra esiste
        extra = Extra.query.get(data['idExtra'])
        if not extra:
            return jsonify({'error': 'L\'extra specificato non esiste'}), 404
            
        # Verifica se l'extra è già associato all'aeroporto
        existing_airport_extra = AirportExtra.query.filter_by(
            idAirport=airport_id,
            idExtra=data['idExtra']
        ).first()
        
        if existing_airport_extra:
            return jsonify({'error': 'Questo extra è già associato all\'aeroporto'}), 400
            
        # Crea la nuova associazione
        new_airport_extra = AirportExtra(
            idAirport=airport_id,
            idExtra=data['idExtra'],
            price=data['price']
        )
        
        db.session.add(new_airport_extra)
        db.session.commit()
        
        return jsonify({
            'id': new_airport_extra.id,
            'idAirport': new_airport_extra.idAirport,
            'idExtra': new_airport_extra.idExtra,
            'price': float(new_airport_extra.price) if new_airport_extra.price else None
        }), 201
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': str(e)}), 500

# Endpoint per modificare il prezzo di un extra in un aeroporto
@app.route('/airports/<int:airport_id>/extras/<int:extra_id>', methods=['PUT'])
def update_airport_extra_price(airport_id, extra_id):
    try:
        data = request.get_json()
        
        # Verifica se l'associazione esiste
        airport_extra = AirportExtra.query.filter_by(
            idAirport=airport_id,
            idExtra=extra_id
        ).first()
        
        if not airport_extra:
            return jsonify({'error': 'Questo extra non è associato all\'aeroporto specificato'}), 404
            
        # Aggiorna il prezzo
        airport_extra.price = data['price']
        
        db.session.commit()
        
        return jsonify({
            'id': airport_extra.id,
            'idAirport': airport_extra.idAirport,
            'idExtra': airport_extra.idExtra,
            'price': float(airport_extra.price) if airport_extra.price else None
        }), 200
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': str(e)}), 500

@app.route('/airports/<int:airport_id>/extras/<int:extra_id>', methods=['OPTIONS'])
def handle_airport_extra_price_preflight(airport_id, extra_id):
    response = jsonify({'message': 'preflight accepted'})
    return response, 200

# Endpoint per rimuovere un extra da un aeroporto
@app.route('/airports/<int:airport_id>/extras/<int:extra_id>', methods=['DELETE'])
def remove_airport_extra(airport_id, extra_id):
    try:
        # Verifica se l'associazione esiste
        airport_extra = AirportExtra.query.filter_by(
            idAirport=airport_id,
            idExtra=extra_id
        ).first()
        
        if not airport_extra:
            return jsonify({'error': 'Questo extra non è associato all\'aeroporto specificato'}), 404
            
        # Rimuovi l'associazione
        db.session.delete(airport_extra)
        db.session.commit()
        
        return jsonify({'message': 'Extra rimosso con successo dall\'aeroporto'}), 200
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': str(e)}), 500

if __name__ == '__main__':
    with app.app_context():
        init_db(app)
        if os.environ.get('WERKZEUG_RUN_MAIN') == 'true':
            try:
                if not is_db_populated():
                    populate_db(app)
            except Exception as e:
                print(f"Errore durante la popolazione del database: {e}")
                
    # Avvio del server Flask
    app.run(host='0.0.0.0', port=5000, debug=True)

