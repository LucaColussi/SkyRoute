from flask import request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from database import db, Airline, Extra, AirlineExtra, Flight, FlightExtra, Ticket, TicketExtra, Airplane, Route, City, Airport, AirportExtra
from .blueprint import routes_bp, create_preflight_response

@routes_bp.route('/airline/extras', methods=['GET'])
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

@routes_bp.route('/airline/extras', methods=['POST'])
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

@routes_bp.route('/airline/extras/<int:extra_id>', methods=['PUT'])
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

@routes_bp.route('/airline/extras/<int:extra_id>', methods=['DELETE'])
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
      
@routes_bp.route('/airline/extras', methods=['OPTIONS'])
def handle_airline_extras_preflight():
    return create_preflight_response()

@routes_bp.route('/airline/extras/<int:extra_id>', methods=['OPTIONS'])
def handle_airline_extra_preflight(extra_id):
    return create_preflight_response()

@routes_bp.route('/airline/flights/<string:flight_code>/extras', methods=['GET'])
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
            return jsonify({'error': 'Non sei autorizzato a visualizzare questo volo'}), 403
            
        # Recupera informazioni sulla rotta
        route = Route.query.get(flight.idRoute)
        if not route:
            return jsonify({'error': 'Rotta del volo non trovata'}), 500
            
        # Recupera gli aeroporti di partenza e arrivo
        departureCity = City.query.get(route.departureCity)
        arrivalCity = City.query.get(route.arrivalCity)
        
        # Recupera gli extra già associati al volo
        flight_extras_query = FlightExtra.query.filter_by(idFlight=flight.id).all()
        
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

@routes_bp.route('/airline/flights/<string:flight_code>/extras', methods=['POST'])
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
        if FlightExtra.query.filter_by(idFlight=flight.id, idExtra=data['idExtra']).first():
            return jsonify({'error': 'Extra già associato al volo'}), 400
            
        # Crea l'associazione tra volo ed extra
        new_flight_extra = FlightExtra(
            idFlight=flight.id,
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

@routes_bp.route('/airline/flights/<string:flight_code>/extras/<int:extra_id>', methods=['DELETE'])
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
        flight_extra = FlightExtra.query.filter_by(idFlight=flight.id, idExtra=extra_id).first()
        if not flight_extra:
            return jsonify({'error': 'Extra non associato al volo'}), 404
            
        # Verifica se ci sono biglietti che hanno acquistato questo extra
        ticket_extras = TicketExtra.query.join(Ticket).filter(
            Ticket.idFlight == flight.id,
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

@routes_bp.route('/airline/flights/<string:flight_code>/extras', methods=['OPTIONS'])
def handle_flight_extras_preflight(flight_code):
    return create_preflight_response()

@routes_bp.route('/airline/flights/<string:flight_code>/extras/<int:extra_id>', methods=['OPTIONS'])
def handle_flight_extra_preflight(flight_code, extra_id):
    return create_preflight_response()

@routes_bp.route('/airline/extras', methods=['OPTIONS'])
def handle_extras_preflight():
    return create_preflight_response()

@routes_bp.route('/airline/extras/<int:extra_id>', methods=['OPTIONS'])
def handle_extra_preflight(extra_id):
    return create_preflight_response()

@routes_bp.route('/airline/extras/<int:extra_id>/price', methods=['PUT'])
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

@routes_bp.route('/airline/extras/<int:extra_id>/price', methods=['OPTIONS'])
def handle_extra_price_preflight(extra_id):
    return create_preflight_response()

@routes_bp.route('/airline/extras/associate/<int:extra_id>', methods=['POST'])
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

@routes_bp.route('/airline/extras/dissociate/<int:extra_id>', methods=['DELETE'])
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
            Flight, FlightExtra.idFlight == Flight.id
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

@routes_bp.route('/airline/extras/associate/<int:extra_id>', methods=['OPTIONS'])
def handle_associate_extra_preflight(extra_id):
    return create_preflight_response()

@routes_bp.route('/airline/extras/dissociate/<int:extra_id>', methods=['OPTIONS'])
def handle_dissociate_extra_preflight(extra_id):
    return create_preflight_response()

# =============================
# Prezzo selezione posto manuale (per compagnia)
# =============================

def _require_airline_and_get(current_user_email: str):
    airline = Airline.query.filter_by(email=current_user_email).first()
    if not airline:
        return None, jsonify({'error': 'Accesso non autorizzato'}), 403
    if airline.requestStatus != 'accepted':
        return None, jsonify({'error': 'La tua richiesta di registrazione non è stata ancora approvata'}), 403
    return airline, None, None


@routes_bp.route('/airline/manual-seat-selection-price', methods=['GET'])
@jwt_required()
def get_manual_seat_selection_price():
    try:
        current_user_email = get_jwt_identity()
        airline, resp, code = _require_airline_and_get(current_user_email)
        if not airline:
            return resp, code

        manual_extra = Extra.query.filter_by(name='Selezione posto manuale', type='airline').first()
        if not manual_extra:
            return jsonify({'price': None, 'configured': False}), 200

        association = AirlineExtra.query.filter_by(idAirline=airline.id, idExtra=manual_extra.id).first()
        if not association:
            return jsonify({'price': None, 'configured': False}), 200
        return jsonify({'price': float(association.price), 'configured': True}), 200
    except Exception as e:
        return jsonify({'error': f'Errore nel recupero del prezzo: {str(e)}'}), 500


@routes_bp.route('/airline/manual-seat-selection-price', methods=['PUT'])
@jwt_required()
def update_manual_seat_selection_price():
    try:
        current_user_email = get_jwt_identity()
        airline, resp, code = _require_airline_and_get(current_user_email)
        if not airline:
            return resp, code

        data = request.get_json() or {}
        if 'price' not in data:
            return jsonify({'error': 'Il campo price è obbligatorio'}), 400
        try:
            price = float(data['price'])
            if price < 0:
                return jsonify({'error': 'Il prezzo non può essere negativo'}), 400
        except (TypeError, ValueError):
            return jsonify({'error': 'Il prezzo deve essere un numero'}), 400

        manual_extra = Extra.query.filter_by(name='Selezione posto manuale', type='airline').first()
        if not manual_extra:
            # crea l'extra se non esiste
            manual_extra = Extra(name='Selezione posto manuale', description='Costo per la scelta manuale del posto', type='airline')
            db.session.add(manual_extra)
            db.session.flush()

        association = AirlineExtra.query.filter_by(idAirline=airline.id, idExtra=manual_extra.id).first()
        if association:
            association.price = price
        else:
            association = AirlineExtra(idAirline=airline.id, idExtra=manual_extra.id, price=price)
            db.session.add(association)

        db.session.commit()
        return jsonify({'message': 'Prezzo selezione posto manuale aggiornato', 'price': price}), 200
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': f'Errore nell\'aggiornamento del prezzo: {str(e)}'}), 500


@routes_bp.route('/airline/manual-seat-selection-price', methods=['OPTIONS'])
def handle_manual_seat_selection_preflight():
    return create_preflight_response()

# Endpoint per ottenere gli extra degli aeroporti
@routes_bp.route('/airport/extras', methods=['GET'])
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

@routes_bp.route('/airport/extras', methods=['OPTIONS'])
def handle_airport_extras_preflight():
    return create_preflight_response()

# Endpoint per ottenere gli extra di un aeroporto specifico
@routes_bp.route('/airports/<int:airport_id>/extras', methods=['GET'])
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

@routes_bp.route('/airports/<int:airport_id>/extras', methods=['OPTIONS'])
def handle_airport_specific_extras_preflight(airport_id):
    return create_preflight_response()

# Endpoint per aggiungere un extra a un aeroporto
@routes_bp.route('/airports/<int:airport_id>/extras', methods=['POST'])
def add_airport_extra(airport_id):
    try:
        data = request.get_json()
        
        # Verifica se l'aeroporto esiste
        airport = Airport.query.get(airport_id)
        if not airport:
            return jsonify({'error': 'L\'aeroporto specificato non esiste'}), 404
        
        # Se viene fornito idExtra, associa un extra esistente
        if 'idExtra' in data:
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
            
        # Se viene fornito name, crea un nuovo extra
        elif 'name' in data:
            # Crea un nuovo extra
            new_extra = Extra(
                name=data['name'],
                description=data.get('description', ''),
                type=data.get('type', 'airport')
            )
            
            db.session.add(new_extra)
            db.session.flush()  # Per ottenere l'ID dell'extra prima del commit
            
            # Crea l'associazione con l'aeroporto
            new_airport_extra = AirportExtra(
                idAirport=airport_id,
                idExtra=new_extra.id,
                price=data['price']
            )
            
        else:
            return jsonify({'error': 'Deve essere fornito idExtra per associare un extra esistente o name per crearne uno nuovo'}), 400
        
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
@routes_bp.route('/airports/<int:airport_id>/extras/<int:extra_id>', methods=['PUT'])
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

@routes_bp.route('/airports/<int:airport_id>/extras/<int:extra_id>', methods=['OPTIONS'])
def handle_airport_extra_price_preflight(airport_id, extra_id):
    return create_preflight_response()

@routes_bp.route('/airports/<int:airport_id>/extras/<int:extra_id>', methods=['DELETE'])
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

# Endpoint pubblico per ottenere gli extra di un volo (per gli utenti)
@routes_bp.route('/public/flights/<string:flight_code>/extras', methods=['GET'])
def get_public_flight_extras(flight_code):
    try:
        # Importa la funzione per ottenere il prezzo degli extra
        from .ticket import get_extra_price
        
        # Recupera il volo
        flight = Flight.query.filter_by(flightCode=flight_code).first()
        if not flight:
            return jsonify({'error': 'Volo non trovato'}), 404
            
        # Recupera l'aereo e la compagnia aerea
        airplane = Airplane.query.filter_by(registration=flight.idAirplane).first()
        if not airplane:
            return jsonify({'error': 'Aereo non trovato'}), 404
            
        airline_id = airplane.idAirline
        
        # Recupera la rotta per ottenere gli aeroporti
        route = Route.query.get(flight.idRoute)
        if not route:
            return jsonify({'error': 'Rotta del volo non trovata'}), 404
        
        # Set per tenere traccia degli extra già aggiunti
        added_extra_ids = set()
        extras_data = []
        
        # 1. Recupera gli extra specifici del volo
        flight_extras_query = FlightExtra.query.filter_by(idFlight=flight.id).all()
        for flight_extra in flight_extras_query:
            extra = Extra.query.get(flight_extra.idExtra)
            if extra and extra.id not in added_extra_ids:
                price = get_extra_price(extra.id, flight.id)
                extras_data.append({
                    'id': extra.id,
                    'name': extra.name,
                    'description': extra.description,
                    'type': extra.type,
                    'price': price,
                    'source': 'flight'
                })
                added_extra_ids.add(extra.id)
        
        # 2. Recupera gli extra della compagnia aerea
        airline_extras_query = AirlineExtra.query.filter_by(idAirline=airline_id).all()
        for airline_extra in airline_extras_query:
            extra = Extra.query.get(airline_extra.idExtra)
            if extra and extra.id not in added_extra_ids:
                price = get_extra_price(extra.id, flight.id)
                extras_data.append({
                    'id': extra.id,
                    'name': extra.name,
                    'description': extra.description,
                    'type': extra.type,
                    'price': price,
                    'source': 'airline'
                })
                added_extra_ids.add(extra.id)
        
        # 3. Extra di aeroplano rimossi: si privilegia Airline/Flight/Airport per semplificare il modello
        
        # 4. Recupera gli extra degli aeroporti (partenza e arrivo)
        departure_airports = Airport.query.filter_by(idCity=route.departureCity).all()
        arrival_airports = Airport.query.filter_by(idCity=route.arrivalCity).all()
        
        all_airports = departure_airports + arrival_airports
        for airport in all_airports:
            airport_extras_query = AirportExtra.query.filter_by(idAirport=airport.id).all()
            for airport_extra in airport_extras_query:
                extra = Extra.query.get(airport_extra.idExtra)
                if extra and extra.id not in added_extra_ids:
                    price = get_extra_price(extra.id, flight.id)
                    extras_data.append({
                        'id': extra.id,
                        'name': extra.name,
                        'description': extra.description,
                        'type': extra.type,
                        'price': price,
                        'source': 'airport'
                    })
                    added_extra_ids.add(extra.id)
        
    # Nota: Non includiamo più automaticamente gli extra generici di tipo 'ticket'
    # (es. assicurazione viaggio) per evitare che vengano mostrati di default
    # se non esplicitamente associati tramite DB a livello di volo/compagnia/aeromobile/aeroporto.
    # Se in futuro si volesse riabilitare, aggiungere qui una logica condizionata.
        
        return jsonify({
            'flightExtras': extras_data
        }), 200
    except Exception as e:
        return jsonify({'error': 'Errore nel recupero degli extra: ' + str(e)}), 500

@routes_bp.route('/public/flights/<string:flight_code>/extras', methods=['OPTIONS'])
def handle_public_flight_extras_preflight(flight_code):
    return create_preflight_response()
