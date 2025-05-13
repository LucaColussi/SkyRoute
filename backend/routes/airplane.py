from flask import request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from database import db, Airplane, Airline, Flight, AirplaneConfiguration, Seat
from .blueprint import routes_bp, create_preflight_response

@routes_bp.route('/airline/airplanes', methods=['GET'])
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
        
        result = []
        for airplane in airplanes:
            # Ottieni la configurazione dell'aereo
            config = AirplaneConfiguration.query.filter_by(idAirplane=airplane.registration).first()
            
            airplane_data = {
                "registration": airplane.registration,
                "model": airplane.model,
                "hasWifi": airplane.hasWifi,
                "configuration": None
            }
            
            if config:
                # Calcola il numero totale di posti
                total_seats = config.seatsPerRow * config.totalRows
                
                airplane_data["configuration"] = {
                    "totalRows": config.totalRows,
                    "seatsPerRow": config.seatsPerRow,
                    "totalSeats": total_seats,
                    "firstClassRows": config.firstClassRows,
                    "businessClassRows": config.businessClassRows,
                    "economyClassRows": config.economyClassRows,
                    "firstClassPrice": float(config.firstClassPrice),
                    "businessClassPrice": float(config.businessClassPrice),
                    "economyClassPrice": float(config.economyClassPrice)
                }
            
            result.append(airplane_data)
        
        return jsonify(result), 200
    except Exception as e:
        return jsonify({'error': 'Errore nel recupero degli aeroplani: ' + str(e)}), 500


@routes_bp.route('/airline/airplanes', methods=['POST'])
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

@routes_bp.route('/airline/airplanes/with-config', methods=['POST'])
@jwt_required()
def add_airplane_with_config():
    try:
        data = request.json
        
        # Ottieni l'email dall'identità del token JWT
        current_user_email = get_jwt_identity()
            
        # Verifica se è una compagnia aerea
        airline = Airline.query.filter_by(email=current_user_email).first()
        if not airline:
            return jsonify({'error': 'Accesso non autorizzato'}), 403
            
        # Verifica se la compagnia aerea è stata approvata
        if airline.requestStatus != 'accepted':
            return jsonify({'error': 'La tua richiesta di registrazione non è stata ancora approvata'}), 403
        
        # Prima crea l'aereo
        airplane_data = data['airplane']
        config_data = data['config']
        
        airplane = Airplane(
            registration=airplane_data['registration'],
            model=airplane_data['model'],
            hasWifi=airplane_data['hasWifi'],
            idAirline=airline.id
        )
        
        db.session.add(airplane)
        db.session.flush()  # Flush per ottenere l'ID prima del commit
        
        # Poi crea la configurazione
        config = AirplaneConfiguration(
            idAirplane=airplane.registration,
            totalRows=config_data['totalRows'],
            seatsPerRow=config_data['seatsPerRow'],
            firstClassRows=config_data['firstClassRows'],
            businessClassRows=config_data['businessClassRows'],
            economyClassRows=config_data['economyClassRows'],
            firstClassPrice=config_data['firstClassPrice'],
            businessClassPrice=config_data['businessClassPrice'],
            economyClassPrice=config_data['economyClassPrice']
        )
        
        db.session.add(config)
        
        # Ora genera automaticamente i posti a sedere in base alla configurazione
        seat_letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
        current_row = 1
        
        # Genera posti First Class
        for row in range(current_row, current_row + config_data['firstClassRows']):
            for col in range(config_data['seatsPerRow']):
                seat = Seat(
                    rowNumber=row,
                    seatLetter=seat_letters[col],
                    hasMoreSpace=True,  # First class ha sempre più spazio
                    seatClass="first",
                    idAirplane=airplane.registration
                )
                db.session.add(seat)
        
        current_row += config_data['firstClassRows']
        
        # Genera posti Business Class
        for row in range(current_row, current_row + config_data['businessClassRows']):
            for col in range(config_data['seatsPerRow']):
                seat = Seat(
                    rowNumber=row,
                    seatLetter=seat_letters[col],
                    hasMoreSpace=True,  # Business class ha più spazio
                    seatClass="business",
                    idAirplane=airplane.registration
                )
                db.session.add(seat)
                
        current_row += config_data['businessClassRows']
        
        # Genera posti Economy Class
        for row in range(current_row, current_row + config_data['economyClassRows']):
            for col in range(config_data['seatsPerRow']):
                # Solo i posti del corridoio o finestrino in economy hanno più spazio
                has_more_space = col == 0 or col == config_data['seatsPerRow'] - 1
                seat = Seat(
                    rowNumber=row,
                    seatLetter=seat_letters[col],
                    hasMoreSpace=has_more_space,
                    seatClass="economy",
                    idAirplane=airplane.registration
                )
                db.session.add(seat)
        
        db.session.commit()
        
        return jsonify({
            "message": "Airplane with configuration added successfully", 
            "registration": airplane.registration
        }), 201
    except Exception as e:
        db.session.rollback()
        print(f"Errore nella creazione dell'aereo con configurazione: {str(e)}")
        return jsonify({"error": str(e)}), 500

@routes_bp.route('/airline/airplanes/<string:registration>', methods=['PUT'])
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


@routes_bp.route('/airline/airplanes/<string:registration>', methods=['DELETE'])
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

@routes_bp.route('/airline/airplanes', methods=['OPTIONS'])
def handle_airline_airplanes_preflight():
    return create_preflight_response()

@routes_bp.route('/airline/airplanes/<string:registration>', methods=['OPTIONS'])
def handle_airline_airplane_preflight(registration):
    return create_preflight_response()

@routes_bp.route('/airline/airplanes/with-config', methods=['OPTIONS'])
def handle_add_airplane_with_config_preflight():
    return create_preflight_response()
