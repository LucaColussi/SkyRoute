from flask import Flask, request, jsonify
from database import db, Passenger, Ticket, Flight, Route, City, BookedSeat, Seat, TicketExtra, Extra, Airline, Airplane, AirlineRoute, FlightExtra, AirlineExtra, AirportExtra, Airport, AirplaneConfiguration, initialize_database
from flask_cors import CORS
import bcrypt
from datetime import datetime, timedelta
# from email_validator import validate_email, EmailNotValidError
import re
import os
from flask_jwt_extended import (
    JWTManager,
    create_access_token,
    create_refresh_token,
    get_jwt_identity,
    jwt_required,
    set_refresh_cookies,
    unset_jwt_cookies,
)

# Import routes blueprint
from routes.routes import routes_bp

app = Flask(__name__)
app.config['SQLALCHEMY_DATABASE_URI'] = 'postgresql://postgres:postgres@db:5432/skyroute_db'
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False

# Configurazione JWT
app.config['JWT_SECRET_KEY'] = os.environ.get('JWT_SECRET_KEY', 'super-secret-key-temporaneo')  # Cambia in produzione!
app.config['JWT_ACCESS_TOKEN_EXPIRES'] = timedelta(hours=24)
# Refresh token con scadenza più lunga
app.config['JWT_REFRESH_TOKEN_EXPIRES'] = timedelta(days=30)
# Abilita utilizzo token anche tramite cookie (oltre agli header)
app.config['JWT_TOKEN_LOCATION'] = ['headers', 'cookies']
# Protezione CSRF per i cookie JWT
app.config['JWT_COOKIE_CSRF_PROTECT'] = True
# Config cookie (valori di default sicuri, personalizzabili via env)
app.config['JWT_COOKIE_SECURE'] = os.environ.get('JWT_COOKIE_SECURE', 'false').lower() == 'true'
app.config['JWT_COOKIE_SAMESITE'] = os.environ.get('JWT_COOKIE_SAMESITE', 'Lax')
jwt = JWTManager(app)

# Debug JWT
@jwt.unauthorized_loader
def unauthorized_callback(callback):
    print(f"=== JWT UNAUTHORIZED ===")
    print(f"Callback: {callback}")
    print(f"Request headers: {dict(request.headers)}")
    return jsonify({'error': 'Token JWT mancante o non valido'}), 401

@jwt.invalid_token_loader
def invalid_token_callback(callback):
    print(f"=== JWT INVALID TOKEN ===")
    print(f"Callback: {callback}")
    print(f"Request headers: {dict(request.headers)}")
    return jsonify({'error': 'Token JWT non valido'}), 401

@jwt.expired_token_loader
def expired_token_callback(jwt_header, jwt_payload):
    print(f"=== JWT EXPIRED TOKEN ===")
    print(f"JWT Header: {jwt_header}")
    print(f"JWT Payload: {jwt_payload}")
    return jsonify({'error': 'Token JWT scaduto'}), 401

# Configurazione CORS con supporto per le credenziali
CORS(app, supports_credentials=True, resources={
    r"/*": {
        "origins": ["http://localhost:4200", "http://localhost:5001", "http://host.docker.internal:4200", "http://127.0.0.1:4200"],
        "methods": ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        "allow_headers": ["Content-Type", "Authorization", "X-Requested-With", "Accept", "Origin"]
    }
})

# Aggiungi un middleware per loggare tutte le richieste
@app.before_request
def log_request_info():
    print(f'=== REQUEST DEBUG ===')
    print(f'Request URL: {request.url}')
    print(f'Request method: {request.method}')
    print(f'Request headers: {dict(request.headers)}')
    print(f'Authorization header: {request.headers.get("Authorization", "MISSING")}')
    print(f'Origin: {request.headers.get("Origin", "MISSING")}')
    print('========================')

# Registra il blueprint per le routes
app.register_blueprint(routes_bp)

initialize_database(app)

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
        
        # Crea token JWT (access + refresh)
        access_token = create_access_token(identity=email)
        refresh_token = create_refresh_token(identity=email)
        
        response = jsonify({
            'message': 'Registrazione completata con successo',
            'user': {
                'id': new_passenger.id,
                'firstName': new_passenger.firstName,
                'lastName': new_passenger.lastName,
                'email': new_passenger.email
            },
            'access_token': access_token
        })
        # Imposta il refresh token come HttpOnly cookie (con CSRF cookie separato)
        set_refresh_cookies(response, refresh_token)
        return response, 201
        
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
                # Crea token JWT (access + refresh)
                access_token = create_access_token(identity=email)
                refresh_token = create_refresh_token(identity=email)
                
                response = jsonify({
                    'message': 'Login completato con successo',
                    'user': {
                        'id': passenger.id,
                        'firstName': passenger.firstName,
                        'lastName': passenger.lastName,
                        'email': passenger.email,
                        'type': 'passenger',
                        'isAdmin': bool(getattr(passenger, 'isAdmin', False))
                    },
                    'access_token': access_token
                })
                set_refresh_cookies(response, refresh_token)
                
                return response, 200
            else:
                return jsonify({'error': 'Password errata'}), 401
        
        # Se non è un passeggero, verifica se è una compagnia aerea
        airline = Airline.query.filter_by(email=email).first()
        if airline:
            # Verifica status - ora permettiamo login anche per status 'pending' (primo accesso)
            if airline.requestStatus == 'denied':
                return jsonify({'error': 'La tua richiesta di registrazione è stata rifiutata'}), 403
            
            # Verifica password
            if bcrypt.checkpw(password.encode('utf-8'), airline.passwordHash.encode('utf-8')):
                # Crea token JWT (access + refresh)
                access_token = create_access_token(identity=email)
                refresh_token = create_refresh_token(identity=email)
                
                # Determina se è il primo accesso (status pending)
                is_first_login = airline.requestStatus == 'pending'
                
                response = jsonify({
                    'message': 'Login completato con successo',
                    'user': {
                        'id': airline.id,
                        'name': airline.name,
                        'iataCode': airline.iataCode,
                        'icaoCode': airline.icaoCode,
                        'email': airline.email,
                        'type': 'airline',
                        'isFirstLogin': is_first_login,
                        'requestStatus': airline.requestStatus
                    },
                    'access_token': access_token
                })
                set_refresh_cookies(response, refresh_token)
                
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

# Endpoint per rinnovare l'access token usando il refresh token
@app.route('/refresh', methods=['POST'])
@jwt_required(refresh=True, locations=["cookies"])  # Refresh solo da cookie
def refresh_access_token():
    try:
        current_user_email = get_jwt_identity()
        new_access = create_access_token(identity=current_user_email)
        # In questa implementazione non ruotiamo il refresh token; opzionale restituirne uno nuovo
        return jsonify({
            'access_token': new_access
        }), 200
    except Exception as e:
        return jsonify({'error': 'Errore durante il refresh del token: ' + str(e)}), 500

@app.route('/refresh', methods=['OPTIONS'])
def handle_refresh_preflight():
    response = jsonify({'message': 'preflight accepted'})
    return response, 200

# Logout: rimuove i cookie JWT (in particolare il refresh)
@app.route('/logout', methods=['POST'])
def logout():
    response = jsonify({'message': 'Logout effettuato'})
    unset_jwt_cookies(response)
    return response, 200

@app.route('/logout', methods=['OPTIONS'])
def handle_logout_preflight():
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
                'type': 'passenger',
                'isAdmin': bool(getattr(passenger, 'isAdmin', False))
            }), 200
        
        # Verifica se è una compagnia aerea
        airline = Airline.query.filter_by(email=current_user_email).first()
        if airline:
            # Controlla se la compagnia aerea è stata rifiutata
            if airline.requestStatus == 'denied':
                return jsonify({'error': 'La tua richiesta di registrazione è stata rifiutata'}), 403
            
            # Determina se è il primo accesso
            is_first_login = airline.requestStatus == 'pending'
                
            return jsonify({
                'id': airline.id,
                'name': airline.name,
                'iataCode': airline.iataCode,
                'icaoCode': airline.icaoCode,
                'country': airline.country,
                'email': airline.email,
                'type': 'airline',
                'isFirstLogin': is_first_login,
                'requestStatus': airline.requestStatus
            }), 200
            
        # Se non è né un passeggero né una compagnia aerea
        return jsonify({'error': 'Utente non trovato'}), 404
            
    except Exception as e:
        return jsonify({'error': 'Errore durante il recupero dei dati: ' + str(e)}), 500

@app.route('/')
def hello():
    return "Backend Flask funziona! Connessione al DB: " + str(db.engine.pool.status())

@app.route('/get/user', methods=['OPTIONS'])
def handle_user_preflight():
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
    # Il database è inizializzato tramite initialize_database

    # Avvio del server Flask
    app.run(host='0.0.0.0', port=5000, debug=True)
