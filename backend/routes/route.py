from flask import request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from database import db, Airline, Route, City, Airplane, Flight, AirlineRoute
from .blueprint import routes_bp, create_preflight_response

@routes_bp.route('/airline/routes', methods=['GET'])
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

@routes_bp.route('/airline/routes', methods=['POST'])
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
        
        # Impedisci che partenza e arrivo siano la stessa città
        if 'departureCityId' in data and 'arrivalCityId' in data:
            try:
                dep_id = int(data['departureCityId']) if data['departureCityId'] is not None else None
                arr_id = int(data['arrivalCityId']) if data['arrivalCityId'] is not None else None
            except (ValueError, TypeError):
                return jsonify({'error': 'Gli ID delle città devono essere numeri validi'}), 400
            if dep_id is not None and arr_id is not None and dep_id == arr_id:
                return jsonify({'error': 'Le città di partenza e arrivo devono essere diverse'}), 400
        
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
            else:
                # Se la rotta esiste già, verifica che le città siano diverse
                if route.departureCity == route.arrivalCity:
                    return jsonify({'error': 'La rotta selezionata non è valida: partenza e arrivo coincidono'}), 400
        
        # Caso 2: L'utente ha specificato solo le città di partenza e arrivo
        elif 'departureCityId' in data and 'arrivalCityId' in data:
            # Verifica che le città esistano
            dep_city = City.query.get(data['departureCityId'])
            arr_city = City.query.get(data['arrivalCityId'])
            
            if not dep_city or not arr_city:
                return jsonify({'error': 'Città di partenza o arrivo non trovate'}), 404
            # Impedisci stessa città
            if dep_city.id == arr_city.id:
                return jsonify({'error': 'Le città di partenza e arrivo devono essere diverse'}), 400
            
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

@routes_bp.route('/airline/routes/<int:airline_route_id>', methods=['DELETE'])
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

@routes_bp.route('/airline/routes', methods=['OPTIONS'])
def handle_airline_routes_preflight():
    return create_preflight_response()

@routes_bp.route('/airline/routes/<int:airline_route_id>', methods=['OPTIONS'])
def handle_airline_route_preflight(airline_route_id):
    return create_preflight_response()
