from flask import request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from database import db, Airline, Airplane, Flight, Ticket, Route, City, Extra, TicketExtra
from datetime import datetime
import bcrypt
from .blueprint import routes_bp, create_preflight_response

@routes_bp.route('/public/airlines', methods=['GET'])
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


@routes_bp.route('/register-airline', methods=['POST'])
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

@routes_bp.route('/register-airline', methods=['OPTIONS'])
def handle_register_airline_preflight():
    return create_preflight_response()

@routes_bp.route('/airlines/pending', methods=['GET'])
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

@routes_bp.route('/airlines/pending', methods=['OPTIONS'])
def handle_pending_airlines_preflight():
    return create_preflight_response()

@routes_bp.route('/airlines/<int:airline_id>/approve', methods=['PUT'])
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

@routes_bp.route('/airlines/<int:airline_id>/approve', methods=['OPTIONS'])
def handle_approve_airline_preflight(airline_id):
    return create_preflight_response()

@routes_bp.route('/airlines/<int:airline_id>/deny', methods=['PUT'])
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

@routes_bp.route('/airlines/<int:airline_id>/deny', methods=['OPTIONS'])
def handle_deny_airline_preflight(airline_id):
    return create_preflight_response()


@routes_bp.route('/airline/statistics/flights', methods=['GET'])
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
        completed_flights = 0
        for f in flights:
            try:
                # Verifica se arrivalRealTime è presente e se è nel passato
                if f.arrivalRealTime:
                    # Convertiamo le date a naive datetime per il confronto
                    arrival_time = f.arrivalRealTime.replace(tzinfo=None) if f.arrivalRealTime.tzinfo else f.arrivalRealTime
                    current_time = now.replace(tzinfo=None) if now.tzinfo else now
                    
                    if arrival_time < current_time:
                        completed_flights += 1
            except Exception:
                # In caso di errore nel confronto, consideriamo il volo non completato
                pass
        
        upcoming_flights = total_flights - completed_flights
        
        # Numero di biglietti venduti per volo
        tickets_by_flight = {}
        for flight in flights:
            tickets_count = Ticket.query.filter_by(idFlight=flight.id).count()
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
            Flight, Ticket.idFlight == Flight.id
        ).filter(Flight.idAirplane.in_(airplanes)).count()
        
        business_tickets = Ticket.query.filter_by(ticketClass='Business').join(
            Flight, Ticket.idFlight == Flight.id
        ).filter(Flight.idAirplane.in_(airplanes)).count()
        
        first_class_tickets = Ticket.query.filter_by(ticketClass='First Class').join(
            Flight, Ticket.idFlight == Flight.id
        ).filter(Flight.idAirplane.in_(airplanes)).count()
        
        total_tickets = economy_tickets + business_tickets + first_class_tickets
        
        # Statistiche mensili per i biglietti
        monthly_tickets = {}
        tickets = Ticket.query.join(Flight, Ticket.idFlight == Flight.id).filter(Flight.idAirplane.in_(airplanes)).all()
        for ticket in tickets:
            month_key = ticket.purchaseDate.strftime('%Y-%m')
            if month_key in monthly_tickets:
                monthly_tickets[month_key] += 1
            else:
                monthly_tickets[month_key] = 1
        
        # Converti in lista ordinata
        monthly_tickets_list = [
            {'month': k, 'tickets': v} for k, v in monthly_tickets.items()
        ]
        monthly_tickets_list.sort(key=lambda x: x['month'])
        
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
            },
            'monthlyTickets': monthly_tickets_list
        }), 200
    except Exception as e:
        return jsonify({'error': 'Errore nel recupero delle statistiche: ' + str(e)}), 500

@routes_bp.route('/airline/statistics/revenue', methods=['GET'])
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
        flight_ids = [f.id for f in flights]
        
        # Calcola le entrate totali
        total_revenue = 0
        revenue_by_flight = {}
        revenue_by_class = {'economy': 0, 'business': 0, 'firstClass': 0}
        revenue_by_month = {}
        
        for flight in flights:
            flight_revenue = 0
            economy_tickets = Ticket.query.filter_by(idFlight=flight.id, ticketClass='Economy').all()
            business_tickets = Ticket.query.filter_by(idFlight=flight.id, ticketClass='Business').all()
            first_class_tickets = Ticket.query.filter_by(idFlight=flight.id, ticketClass='First Class').all()
            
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
        tickets = Ticket.query.filter(Ticket.idFlight.in_(flight_ids)).all()
        for ticket in tickets:
            # Recupera gli extra acquistati con il biglietto
            ticket_extras = TicketExtra.query.filter_by(idTicket=ticket.id).all()
            for ticket_extra in ticket_extras:
                extra = Extra.query.get(ticket_extra.idExtra)
                # Il prezzo è salvato in TicketExtra, non in Extra
                extra_price = float(ticket_extra.price) if ticket_extra.price else 0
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

@routes_bp.route('/airline/statistics/flights', methods=['OPTIONS'])
def handle_flight_statistics_preflight():
    return create_preflight_response()

@routes_bp.route('/airline/statistics/revenue', methods=['OPTIONS'])
def handle_revenue_report_preflight():
    return create_preflight_response()

# Endpoint per l'admin per aggiungere direttamente compagnie aeree
@routes_bp.route('/admin/airlines', methods=['POST'])
def admin_add_airline():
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
        
        # Creazione nuova compagnia aerea con stato 'pending' (deve fare primo accesso)
        new_airline = Airline(
            name=data['name'],
            iataCode=data['iataCode'],
            icaoCode=data['icaoCode'],
            country=data['country'],
            email=email,
            passwordHash=password_hash.decode('utf-8'),
            requestStatus='pending'  # Stato pending finché non fa il primo accesso
        )
        
        # Salvataggio nel database
        db.session.add(new_airline)
        db.session.commit()
        
        return jsonify({
            'message': 'Compagnia aerea aggiunta con successo dall\'admin',
            'airline': {
                'id': new_airline.id,
                'name': new_airline.name,
                'iataCode': new_airline.iataCode,
                'icaoCode': new_airline.icaoCode,
                'country': new_airline.country,
                'email': new_airline.email,
                'requestStatus': new_airline.requestStatus
            }
        }), 201
        
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': 'Errore durante l\'aggiunta della compagnia aerea: ' + str(e)}), 500

@routes_bp.route('/admin/airlines', methods=['OPTIONS'])
def handle_admin_add_airline_preflight():
    return create_preflight_response()

# Endpoint per il cambio password del primo accesso
@routes_bp.route('/airline/first-login/change-password', methods=['PUT'])
@jwt_required()
def change_first_login_password():
    try:
        # Ottieni l'email dall'identità del token JWT
        current_user_email = get_jwt_identity()
        
        # Verifica se è una compagnia aerea
        airline = Airline.query.filter_by(email=current_user_email).first()
        if not airline:
            return jsonify({'error': 'Accesso non autorizzato'}), 403
        
        # Verifica che sia il primo accesso (status pending)
        if airline.requestStatus != 'pending':
            return jsonify({'error': 'Operazione non consentita. Il primo accesso è già stato completato.'}), 403
        
        data = request.get_json()
        
        # Validazione dei dati richiesti
        if 'newPassword' not in data:
            return jsonify({'error': 'La nuova password è obbligatoria'}), 400
        
        # Hash della nuova password
        salt = bcrypt.gensalt()
        new_password_hash = bcrypt.hashpw(data['newPassword'].encode('utf-8'), salt)
        
        # Aggiorna password e status
        airline.passwordHash = new_password_hash.decode('utf-8')
        airline.requestStatus = 'accepted'  # Cambia lo status da pending a accepted
        
        db.session.commit()
        
        return jsonify({
            'message': 'Password cambiata con successo. Primo accesso completato.',
            'airline': {
                'id': airline.id,
                'name': airline.name,
                'email': airline.email,
                'requestStatus': airline.requestStatus
            }
        }), 200
        
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': 'Errore durante il cambio password: ' + str(e)}), 500

@routes_bp.route('/airline/first-login/change-password', methods=['OPTIONS'])
def handle_change_first_login_password_preflight():
    return create_preflight_response()