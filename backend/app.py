from flask import Flask, request, jsonify
from database import db, init_db, populate_db, Passenger, Ticket, Flight, Route, City, BookedSeat, Seat, TicketExtra, Extra, Airline, Airplane, AirlineRoute, FlightExtra, AirlineExtra, AirportExtra, Airport, is_db_populated, AirplaneConfiguration
from flask_cors import CORS
import bcrypt
from datetime import datetime, timedelta
# from email_validator import validate_email, EmailNotValidError
import re
import os
from flask_jwt_extended import JWTManager, create_access_token, get_jwt_identity, jwt_required

# Import routes blueprint
from routes.routes import routes_bp

app = Flask(__name__)
app.config['SQLALCHEMY_DATABASE_URI'] = 'postgresql://postgres:postgres@db:5432/skyroute_db'
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False

# Configurazione JWT
app.config['JWT_SECRET_KEY'] = os.environ.get('JWT_SECRET_KEY', 'super-secret-key-temporaneo')  # Cambia in produzione!
app.config['JWT_ACCESS_TOKEN_EXPIRES'] = timedelta(hours=24)
jwt = JWTManager(app)

# Configurazione CORS con supporto per le credenziali
CORS(app, supports_credentials=True, resources={r"/*": {"origins": "http://localhost:4200"}})

# Registra il blueprint per le routes
app.register_blueprint(routes_bp)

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

# Funzione per ottenere l'ID della compagnia aerea dal token
def get_airline_id_from_token(token):
    if not token:
        return None
        
    try:
        # Rimuovere 'Bearer ' se presente
        if token.startswith('Bearer '):
            token = token[7:]
        
        # Memorizza temporaneamente il token corrente e imposta quello fornito
        from flask import _app_ctx_stack
        import flask_jwt_extended as flask_jwt
        
        ctx = _app_ctx_stack.top
        original_jwt_header = getattr(ctx, 'jwt_header', None)
        setattr(ctx, 'jwt_header', {'Authorization': f'Bearer {token}'})
        
        try:
            # Usa get_jwt_identity per ottenere l'email
            email = get_jwt_identity()
            
            # Cercare la compagnia aerea con questa email
            airline = Airline.query.filter_by(email=email).first()
            
            if not airline:
                return None
                
            # Verificare se la compagnia aerea è accettata
            if airline.requestStatus != 'accepted':
                return None
                
            return airline.id
        finally:
            # Ripristina il token originale
            if original_jwt_header:
                setattr(ctx, 'jwt_header', original_jwt_header)
            else:
                delattr(ctx, 'jwt_header')
    except Exception as e:
        print(f"Errore nella decodifica del token: {str(e)}")
        return None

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

