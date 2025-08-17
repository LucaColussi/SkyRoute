from flask import request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from database import db, Airline, Flight, Route, City, Airplane, AirlineRoute, Ticket, AirplaneConfiguration, FlightExtra, Airport
from .blueprint import routes_bp, create_preflight_response

@routes_bp.route('/airline/routes/<int:route_id>/previous-flight-code', methods=['GET'])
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

@routes_bp.route('/airline/routes/<int:route_id>/previous-flight-code', methods=['OPTIONS'])
def handle_previous_flight_code_preflight(route_id):
    return create_preflight_response()

@routes_bp.route('/public/flights', methods=['GET'])
def get_public_flights():
    try:
        # Recupera i parametri di filtro dalla query string (opzionali)
        departure_city = request.args.get('departureCity')
        arrival_city = request.args.get('arrivalCity')
        min_price = request.args.get('minPrice')
        max_price = request.args.get('maxPrice')
        airline_code = request.args.get('airlineCode')
        
        print(f"🔍 BACKEND SEARCH - Filtri ricevuti:")
        print(f"  - departureCity: {departure_city}")
        print(f"  - arrivalCity: {arrival_city}")
        print(f"  - minPrice: {min_price}")
        print(f"  - maxPrice: {max_price}")
        print(f"  - airlineCode: {airline_code}")
        
        # Query di base per i voli
        query = db.session.query(Flight)
        
        # Applica i filtri se forniti
        if departure_city or arrival_city:
            query = query.join(Route, Flight.idRoute == Route.id)
            
            if departure_city:
                # Join con la tabella City per la città di partenza
                departure_city_alias = db.aliased(City)
                query = query.join(departure_city_alias, Route.departureCity == departure_city_alias.id)
                # Ricerca case-insensitive e parziale
                query = query.filter(departure_city_alias.name.ilike(f'%{departure_city}%'))
                print(f"🏙️ BACKEND SEARCH - Filtro partenza applicato: {departure_city}")
                
            if arrival_city:
                # Join con la tabella City per la città di arrivo (usando alias)
                arrival_city_alias = db.aliased(City)
                query = query.join(arrival_city_alias, Route.arrivalCity == arrival_city_alias.id)
                # Ricerca case-insensitive e parziale
                query = query.filter(arrival_city_alias.name.ilike(f'%{arrival_city}%'))
                print(f"🏙️ BACKEND SEARCH - Filtro arrivo applicato: {arrival_city}")
        
        if min_price:
            try:
                min_price_float = float(min_price)
                query = query.filter(Flight.economyPrice >= min_price_float)
                print(f"💰 BACKEND SEARCH - Filtro prezzo minimo applicato: {min_price_float}")
            except ValueError:
                print(f"❌ BACKEND SEARCH - Prezzo minimo non valido: {min_price}")
            
        if max_price:
            try:
                max_price_float = float(max_price)
                query = query.filter(Flight.economyPrice <= max_price_float)
                print(f"💰 BACKEND SEARCH - Filtro prezzo massimo applicato: {max_price_float}")
            except ValueError:
                print(f"❌ BACKEND SEARCH - Prezzo massimo non valido: {max_price}")
            
        if airline_code:
            # Ottiene gli aeroplani dell'airline con il codice specificato
            airline = Airline.query.filter_by(iataCode=airline_code).first()
            if airline:
                airplanes = [a.registration for a in Airplane.query.filter_by(idAirline=airline.id).all()]
                query = query.filter(Flight.idAirplane.in_(airplanes))
                print(f"✈️ BACKEND SEARCH - Filtro compagnia aerea applicato: {airline_code}")
            else:
                # Se l'airline non esiste, restituisce una lista vuota
                print(f"❌ BACKEND SEARCH - Compagnia aerea non trovata: {airline_code}")
                return jsonify([]), 200
                
        # Esegue la query
        flights = query.all()
        print(f"📊 BACKEND SEARCH - Trovati {len(flights)} voli dopo i filtri")
        
        flights_data = []
        for flight in flights:
            # Recupera informazioni sulla rotta
            route = Route.query.get(flight.idRoute)
            departure_city_obj = City.query.get(route.departureCity) if route else None
            arrival_city_obj = City.query.get(route.arrivalCity) if route else None
            
            # Recupera aeroporti di default per le città (primo disponibile)
            departure_airport = None
            arrival_airport = None
            try:
                if departure_city_obj:
                    departure_airport = db.session.execute(
                        db.select(Airport).where(Airport.idCity == departure_city_obj.id).order_by(Airport.id.asc())
                    ).scalars().first()
                if arrival_city_obj:
                    arrival_airport = db.session.execute(
                        db.select(Airport).where(Airport.idCity == arrival_city_obj.id).order_by(Airport.id.asc())
                    ).scalars().first()
            except Exception:
                pass
            
            # Recupera informazioni sull'aereo e sulla compagnia aerea
            airplane = Airplane.query.filter_by(registration=flight.idAirplane).first()
            airline = None
            if airplane:
                airline = Airline.query.get(airplane.idAirline)
            
            flights_data.append({
                'id': flight.id,
                'flightCode': flight.flightCode,
                'departureRealTime': flight.departureRealTime.isoformat(),
                'arrivalRealTime': flight.arrivalRealTime.isoformat(),
                'departureTime': flight.departureTime.isoformat() if flight.departureTime else None,
                'arrivalTime': flight.arrivalTime.isoformat() if flight.arrivalTime else None,
                'departureCity': departure_city_obj.name if departure_city_obj else 'Non disponibile',
                'arrivalCity': arrival_city_obj.name if arrival_city_obj else 'Non disponibile',
                'departureAirportId': departure_airport.id if departure_airport else None,
                'arrivalAirportId': arrival_airport.id if arrival_airport else None,
                'departureAirportName': departure_airport.name if departure_airport else None,
                'arrivalAirportName': arrival_airport.name if arrival_airport else None,
                'route': {
                    'departureCityId': departure_city_obj.id if departure_city_obj else None,
                    'arrivalCityId': arrival_city_obj.id if arrival_city_obj else None,
                    'departureCityName': departure_city_obj.name if departure_city_obj else None,
                    'arrivalCityName': arrival_city_obj.name if arrival_city_obj else None,
                    'departureAirport': departure_airport.id if departure_airport else None,
                    'arrivalAirport': arrival_airport.id if arrival_airport else None,
                    'departureAirportName': departure_airport.name if departure_airport else None,
                    'arrivalAirportName': arrival_airport.name if arrival_airport else None
                },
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

@routes_bp.route('/airline/flights', methods=['GET'])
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

@routes_bp.route('/airline/flights', methods=['POST'])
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
            
            # Verifica dettagliata dei prezzi
            print(f"DEBUG - add_airline_flight: Dettagli prezzi:")
            print(f"  economyPrice presente: {'economyPrice' in data}")
            print(f"  businessPrice presente: {'businessPrice' in data}")
            print(f"  firstClassPrice presente: {'firstClassPrice' in data}")
            
            # Controllo dei valori di prezzo nulli
            economy_price = data.get('economyPrice')
            business_price = data.get('businessPrice')
            first_class_price = data.get('firstClassPrice')
            
            print(f"  economyPrice value: {economy_price}")
            print(f"  businessPrice value: {business_price}")
            print(f"  firstClassPrice value: {first_class_price}")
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
            
            # Debug dopo la creazione del volo
            print(f"DEBUG - add_airline_flight: Prezzi salvati nell'oggetto Flight:")
            print(f"  economyPrice: {new_flight.economyPrice}")
            print(f"  businessPrice: {new_flight.businessPrice}")
            print(f"  firstClassPrice: {new_flight.firstClassPrice}")
            
            # Salvataggio nel database
            db.session.add(new_flight)
            db.session.commit()
            print(f"DEBUG - add_airline_flight: Volo creato con successo")
            
            # Verifico i dati dopo il commit
            flight_saved = Flight.query.filter_by(flightCode=data['flightCode']).first()
            print(f"DEBUG - add_airline_flight: Prezzi dopo il commit:")
            print(f"  economyPrice: {flight_saved.economyPrice}")
            print(f"  businessPrice: {flight_saved.businessPrice}")
            print(f"  firstClassPrice: {flight_saved.firstClassPrice}")
            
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

@routes_bp.route('/airline/flights/<string:flight_code>', methods=['PUT'])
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

@routes_bp.route('/airline/flights/<string:flight_code>', methods=['DELETE'])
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
        tickets = Ticket.query.filter_by(idFlight=flight.id).all()
        if tickets:
            return jsonify({'error': 'Non è possibile eliminare il volo perché ci sono biglietti associati ad esso'}), 400
            
        # Elimina gli extra associati al volo
        FlightExtra.query.filter_by(idFlight=flight.id).delete()
            
        # Elimina il volo
        db.session.delete(flight)
        db.session.commit()
        
        return jsonify({
            'message': 'Volo eliminato con successo'
        }), 200
        
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': 'Errore nell\'eliminazione del volo: ' + str(e)}), 500

@routes_bp.route('/airline/flights', methods=['OPTIONS'])
def handle_airline_flights_preflight():
    return create_preflight_response()

@routes_bp.route('/airline/flights/<string:flight_code>', methods=['OPTIONS'])
def handle_airline_flight_preflight(flight_code):
    return create_preflight_response()

@routes_bp.route('/public/flights/<string:flight_code>', methods=['GET'])
def get_public_flight_details(flight_code):
    try:
        # Cerca il volo per codice
        flight = Flight.query.filter_by(flightCode=flight_code).first()
        
        if not flight:
            return jsonify({'error': 'Volo non trovato'}), 404
            
        # Recupera informazioni sulla rotta
        route = Route.query.get(flight.idRoute)
        departure_city = City.query.get(route.departureCity)
        arrival_city = City.query.get(route.arrivalCity)
        
        # Recupera informazioni sull'aereo e sulla compagnia aerea
        airplane = Airplane.query.filter_by(registration=flight.idAirplane).first()
        airline = None
        if airplane:
            airline = Airline.query.get(airplane.idAirline)
        
        flight_data = {
            'id': flight.id,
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
        }
        
        return jsonify(flight_data), 200
    except Exception as e:
        return jsonify({'error': 'Errore nel recupero del volo: ' + str(e)}), 500

@routes_bp.route('/public/flights/<string:flight_code>', methods=['OPTIONS'])
def handle_public_flight_details_preflight(flight_code):
    return create_preflight_response()

@routes_bp.route('/public/flights/<string:flight_code>/airplane', methods=['GET'])
def get_flight_airplane_details(flight_code):
    try:
        # Verifica che il volo esista
        flight = Flight.query.filter_by(flightCode=flight_code).first()
        if not flight:
            return jsonify({'error': 'Volo non trovato'}), 404
        
        # Ottieni i dettagli dell'aereo
        airplane = Airplane.query.filter_by(registration=flight.idAirplane).first()
        if not airplane:
            return jsonify({'error': 'Aereo non trovato'}), 404
        
        # Ottieni la configurazione dell'aereo
        config = AirplaneConfiguration.query.filter_by(idAirplane=airplane.registration).first()
        
        # Crea la risposta
        airplane_data = {
            'registration': airplane.registration,
            'model': airplane.model,
            'hasWifi': airplane.hasWifi,
            'flightId': flight.id,  # Aggiungo l'ID del volo
            'configuration': None
        }
        
        if config:
            # Calcola il numero totale di posti
            total_seats = config.seatsPerRow * config.totalRows
            
            airplane_data['configuration'] = {
                'totalRows': config.totalRows,
                'seatsPerRow': config.seatsPerRow,
                'totalSeats': total_seats,
                'firstClassRows': config.firstClassRows,
                'businessClassRows': config.businessClassRows,
                'economyClassRows': config.economyClassRows,
                'firstClassPrice': float(config.firstClassPrice),
                'businessClassPrice': float(config.businessClassPrice),
                'economyClassPrice': float(config.economyClassPrice)
            }
        
        return jsonify(airplane_data), 200
    except Exception as e:
        return jsonify({'error': 'Errore nel recupero dei dettagli dell\'aereo: ' + str(e)}), 500

@routes_bp.route('/public/flights/<string:flight_code>/airplane', methods=['OPTIONS'])
def handle_flight_airplane_details_preflight(flight_code):
    return create_preflight_response()

@routes_bp.route('/public/flights/id/<int:flight_id>', methods=['GET'])
def get_public_flight_details_by_id(flight_id):
    try:
        # Cerca il volo per ID
        flight = Flight.query.get(flight_id)
        
        if not flight:
            return jsonify({'error': 'Volo non trovato'}), 404
            
        # Recupera informazioni sulla rotta
        route = Route.query.get(flight.idRoute)
        departure_city = City.query.get(route.departureCity)
        arrival_city = City.query.get(route.arrivalCity)
        
        # Recupera aeroporti di default per le città (primo disponibile)
        departure_airport = db.session.execute(
            db.select(Airport).where(Airport.idCity == departure_city.id).order_by(Airport.id.asc())
        ).scalars().first() if departure_city else None
        arrival_airport = db.session.execute(
            db.select(Airport).where(Airport.idCity == arrival_city.id).order_by(Airport.id.asc())
        ).scalars().first() if arrival_city else None
        
        # Recupera informazioni sull'aereo e sulla compagnia aerea
        airplane = Airplane.query.filter_by(registration=flight.idAirplane).first()
        airline = None
        if airplane:
            airline = Airline.query.get(airplane.idAirline)
        
        flight_data = {
            'id': flight.id,
            'flightCode': flight.flightCode,
            'departureRealTime': flight.departureRealTime.isoformat(),
            'arrivalRealTime': flight.arrivalRealTime.isoformat(),
            'departureTime': flight.departureTime.isoformat() if flight.departureTime else None,
            'arrivalTime': flight.arrivalTime.isoformat() if flight.arrivalTime else None,
            'departureCity': departure_city.name if departure_city else None,
            'arrivalCity': arrival_city.name if arrival_city else None,
            'departureAirportId': departure_airport.id if departure_airport else None,
            'arrivalAirportId': arrival_airport.id if arrival_airport else None,
            'departureAirportName': departure_airport.name if departure_airport else None,
            'arrivalAirportName': arrival_airport.name if arrival_airport else None,
            'route': {
                'departureCityId': departure_city.id if departure_city else None,
                'arrivalCityId': arrival_city.id if arrival_city else None,
                'departureCityName': departure_city.name if departure_city else None,
                'arrivalCityName': arrival_city.name if arrival_city else None,
                'departureAirport': departure_airport.id if departure_airport else None,
                'arrivalAirport': arrival_airport.id if arrival_airport else None,
                'departureAirportName': departure_airport.name if departure_airport else None,
                'arrivalAirportName': arrival_airport.name if arrival_airport else None
            },
            'economyPrice': float(flight.economyPrice) if flight.economyPrice else None,
            'firstClassPrice': float(flight.firstClassPrice) if flight.firstClassPrice else None,
            'businessPrice': float(flight.businessPrice) if flight.businessPrice else None,
            'airline': {
                'name': airline.name if airline else 'Sconosciuta',
                'iataCode': airline.iataCode if airline else 'XX'
            } if airline else None
        }
        
        return jsonify(flight_data), 200
    except Exception as e:
        return jsonify({'error': 'Errore nel recupero del volo: ' + str(e)}), 500

@routes_bp.route('/public/flights/id/<int:flight_id>', methods=['OPTIONS'])
def handle_public_flight_details_by_id_preflight(flight_id):
    return create_preflight_response()
