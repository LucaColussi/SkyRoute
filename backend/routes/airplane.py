from flask import request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from database import db, Airplane, Airline, Flight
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
