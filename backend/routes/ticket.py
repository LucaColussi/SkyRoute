from flask import request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from database import db, Ticket, TicketExtra, BookedSeat, Passenger, Flight, Extra, Seat, AirlineExtra, AirportExtra, FlightExtra, Route, City, Airplane, Airline, AirplaneExtra, SeatExtra, Airport
from datetime import datetime
from .blueprint import routes_bp, create_preflight_response
from sqlalchemy.exc import IntegrityError, InternalError

def get_extra_price(extra_id, flight_id=None):
    """
    Ottiene il prezzo corretto di un extra basandosi sul contesto del volo.
    Logica di priorità:
    1. FlightExtra (specifico per il volo)
    2. AirlineExtra (specifico per la compagnia aerea del volo)
    3. Altri tipi specifici (airplane, airport, seat, ticket)
    Restituisce 0 se non trova un prezzo per il contesto dato.
    """
    from database import Route, Airport, AirplaneExtra, SeatExtra
    
    extra = Extra.query.get(extra_id)
    if not extra:
        print(f"❌ BACKEND DEBUG - Extra {extra_id} non trovato")
        return 0.00
    
    print(f"🔍 BACKEND DEBUG - Ricerca prezzo per extra {extra_id} (nome: '{extra.name}', tipo: '{extra.type}')")
    
    if not flight_id:
        print(f"❌ BACKEND DEBUG - flight_id non fornito per extra {extra_id}")
        return 0.00
    
    # 1. PRIORITÀ MASSIMA: Extra specifici del volo (FlightExtra)
    flight_extra = FlightExtra.query.filter_by(idFlight=flight_id, idExtra=extra_id).first()
    if flight_extra and flight_extra.price is not None:
        print(f"✈️ BACKEND DEBUG - Trovato prezzo FlightExtra per {extra.name}: {flight_extra.price}€")
        return float(flight_extra.price)
    
    # 2. PRIORITÀ ALTA: Recupera informazioni del volo per altri tipi di extra
    flight = Flight.query.get(flight_id)
    if not flight:
        print(f"❌ BACKEND DEBUG - Volo {flight_id} non trovato")
        return 0.00
    
    # Recupera l'aeroplano e la compagnia aerea
    airplane = Airplane.query.filter_by(registration=flight.idAirplane).first()
    if not airplane:
        print(f"❌ BACKEND DEBUG - Aeroplano {flight.idAirplane} non trovato per volo {flight_id}")
        return 0.00
    
    print(f"🔍 BACKEND DEBUG - Volo {flight_id}: aeroplano {airplane.registration}, compagnia {airplane.idAirline}")
    
    # 3. PRIORITÀ ALTA: Extra della compagnia aerea (AirlineExtra)
    # Controlla sempre AirlineExtra indipendentemente dal tipo dell'extra
    airline_extra = AirlineExtra.query.filter_by(
        idExtra=extra_id, 
        idAirline=airplane.idAirline
    ).first()
    if airline_extra and airline_extra.price is not None:
        print(f"�️ BACKEND DEBUG - Trovato prezzo AirlineExtra per {extra.name}: {airline_extra.price}€")
        return float(airline_extra.price)
    
    # 4. TIPI SPECIFICI: Se non trovato in AirlineExtra, prova altri tipi
    
    # Extra dell'aeroplano
    if extra.type == 'airplane':
        airplane_extra = AirplaneExtra.query.filter_by(
            idExtra=extra_id, 
            idAirplane=flight.idAirplane
        ).first()
        if airplane_extra and airplane_extra.price is not None:
            print(f"🛩️ BACKEND DEBUG - Trovato prezzo AirplaneExtra per {extra.name}: {airplane_extra.price}€")
            return float(airplane_extra.price)
    
    # Extra dell'aeroporto
    elif extra.type == 'airport':
        route = Route.query.get(flight.idRoute)
        if route:
            departure_city = route.departureCity
            arrival_city = route.arrivalCity
            
            # Cerca negli aeroporti di partenza e arrivo
            departure_airports = Airport.query.filter_by(idCity=departure_city).all()
            arrival_airports = Airport.query.filter_by(idCity=arrival_city).all()
            
            for airport in departure_airports + arrival_airports:
                airport_extra = AirportExtra.query.filter_by(
                    idExtra=extra_id, 
                    idAirport=airport.id
                ).first()
                if airport_extra and airport_extra.price is not None:
                    print(f"🏢 BACKEND DEBUG - Trovato prezzo AirportExtra per {extra.name}: {airport_extra.price}€")
                    return float(airport_extra.price)
    
    # Extra del posto (seat)
    elif extra.type == 'seat':
        seat_extra = SeatExtra.query.filter_by(idExtra=extra_id).first()
        if seat_extra and seat_extra.price is not None:
            print(f"💺 BACKEND DEBUG - Trovato prezzo SeatExtra per {extra.name}: {seat_extra.price}€")
            return float(seat_extra.price)
    
    # Extra del biglietto (ticket)
    elif extra.type == 'ticket':
        # Per gli extra tipo ticket, cerca in tabelle specifiche o usa prezzi fissi
        existing_ticket_extra = TicketExtra.query.filter_by(idExtra=extra_id).first()
        if existing_ticket_extra and existing_ticket_extra.price is not None:
            print(f"🎫 BACKEND DEBUG - Trovato prezzo da TicketExtra esistente per {extra.name}: {existing_ticket_extra.price}€")
            return float(existing_ticket_extra.price)
    
    print(f"❌ BACKEND DEBUG - Nessun prezzo trovato per extra {extra_id} ('{extra.name}') nel contesto del volo {flight_id}")
    return 0.00

@routes_bp.route('/tickets/purchase', methods=['POST'])
@jwt_required()
def purchase_tickets():
    try:
        print("=== TICKET PURCHASE DEBUG ===")
        print(f"Request headers: {dict(request.headers)}")
        print(f"Authorization header: {request.headers.get('Authorization', 'MISSING')}")
        
        current_user_email = get_jwt_identity()
        print(f"Current user email from JWT: {current_user_email}")
        
        data = request.get_json()
        print(f"=== FULL REQUEST DATA ===")
        print(f"Request data: {data}")
        print(f"Request data type: {type(data)}")
        if 'passengers' in data:
            print(f"Number of passengers: {len(data['passengers'])}")
            for i, passenger in enumerate(data['passengers']):
                print(f"Passenger {i}: {passenger}")
                if 'type' in passenger:
                    print(f"  - type field: '{passenger['type']}' (type: {type(passenger['type'])})")
        print("=========================")
        
        # Validazione dei dati richiesti
        required_fields = ['flightId', 'passengers', 'paymentDetails']
        for field in required_fields:
            if field not in data:
                print(f"Missing required field: {field}")
                return jsonify({'error': f'Il campo {field} è obbligatorio'}), 400
        
        flight_id = data['flightId']
        passengers_data = data['passengers']
        payment_details = data['paymentDetails']
        billing_address = data.get('billingAddress', {})
        
        # Verifica che il volo esista
        flight = Flight.query.get(flight_id)
        if not flight:
            return jsonify({'error': 'Volo non trovato'}), 404
        
        # Lista per tenere traccia dei biglietti creati
        created_tickets = []
        
        # Simula il processamento del pagamento
        # In una implementazione reale, qui si integrerebbe con un gateway di pagamento
        total_amount = payment_details.get('totalAmount', 0)
        card_number = payment_details.get('cardNumber', '')
        card_holder_name = payment_details.get('cardHolderName', '')
        
        # Validazione base del pagamento
        if not card_number or len(card_number) != 16:
            return jsonify({'error': 'Numero di carta non valido'}), 400
        
        if not card_holder_name:
            return jsonify({'error': 'Nome del titolare della carta richiesto'}), 400
        
        # Crea i biglietti per ogni passeggero
        for i, passenger_data in enumerate(passengers_data):
            print(f"\n=== PROCESSING PASSENGER {i} ===")
            print(f"DEBUG PURCHASE - Processing passenger data: {passenger_data}")
            print(f"DEBUG PURCHASE - passenger_data type: {type(passenger_data)}")
            print(f"DEBUG PURCHASE - passenger_data keys: {list(passenger_data.keys())}")
            
            # Ottieni l'email dell'utente autenticato dal token JWT
            current_user_email = get_jwt_identity()
            
            # Trova il passeggero dall'email dell'utente autenticato
            passenger = Passenger.query.filter_by(email=current_user_email).first()
            
            if not passenger:
                return jsonify({'error': 'Utente non trovato. Effettua il login.'}), 404
            
            # Determina la classe del biglietto
            print(f"DEBUG PURCHASE - Looking for 'ticketClass' field in passenger_data...")
            if 'ticketClass' in passenger_data:
                print(f"DEBUG PURCHASE - 'ticketClass' field found!")
            else:
                print(f"DEBUG PURCHASE - 'ticketClass' field NOT found!")
                print(f"DEBUG PURCHASE - Available keys: {list(passenger_data.keys())}")
                # Fallback al campo 'type' per compatibilità
                if 'type' in passenger_data:
                    print(f"DEBUG PURCHASE - Using 'type' field as fallback")
            
            # Prima prova con ticketClass, poi fallback a type per compatibilità
            original_ticket_class = passenger_data.get('ticketClass', passenger_data.get('type', 'Economy'))
            print(f"DEBUG PURCHASE - Original ticket class from request: '{original_ticket_class}' (type: {type(original_ticket_class)})")
            
            # Normalizza la classe del biglietto per garantire coerenza
            if original_ticket_class.lower() == 'economy':
                ticket_class = 'Economy'
            elif original_ticket_class.lower() == 'business':
                ticket_class = 'Business'
            elif original_ticket_class.lower() in ['first', 'first class', 'firstclass']:
                ticket_class = 'First Class'
            else:
                ticket_class = 'Economy'  # Default per valori non riconosciuti
                print(f"DEBUG PURCHASE - WARNING: Unrecognized class '{original_ticket_class}', defaulting to Economy")
            
            print(f"DEBUG PURCHASE - Normalized ticket class: '{ticket_class}'")
            
            print(f"DEBUG PURCHASE - Creating ticket for passenger {passenger.id}, class: {ticket_class}")
            
            # Ottieni i nomi del passeggero dai dati inviati
            passenger_first_name = passenger_data.get('firstName', '')
            passenger_last_name = passenger_data.get('lastName', '')
            
            if not passenger_first_name or not passenger_last_name:
                return jsonify({'error': 'Nome e cognome del passeggero sono obbligatori'}), 400
            
            # Ottieni il prezzo della selezione manuale del posto, se applicabile
            assigned_seat_id = passenger_data.get('assignedSeatId')
            seat_selection_price = 0.00
            is_seat_manually_selected = False
            
            if 'seatSelectionPrice' in passenger_data:
                seat_selection_price = float(passenger_data.get('seatSelectionPrice', 0.00))
            elif assigned_seat_id:
                # Se c'è un posto assegnato ma non un prezzo specificato, usa il prezzo standard
                seat_selection_price = 15.00
            
            # Determina se il posto è stato scelto manualmente
            if 'isSeatManuallySelected' in passenger_data:
                is_seat_manually_selected = bool(passenger_data.get('isSeatManuallySelected', False))
            elif assigned_seat_id and seat_selection_price > 0:
                # Se c'è un posto assegnato e un prezzo > 0, assume che sia stato scelto manualmente
                is_seat_manually_selected = True
            
            print(f"DEBUG PURCHASE - Seat selection price: {seat_selection_price}")
            print(f"DEBUG PURCHASE - Is seat manually selected: {is_seat_manually_selected}")
            
            # Crea il biglietto
            print(f"DEBUG PURCHASE - About to create ticket object with:")
            print(f"  - purchaseDate: {datetime.now()}")
            print(f"  - ticketClass: '{ticket_class}'")
            print(f"  - idPassenger: {passenger.id}")
            print(f"  - idFlight: {flight_id}")
            print(f"  - passengerFirstName: '{passenger_first_name}'")
            print(f"  - passengerLastName: '{passenger_last_name}'")
            print(f"  - seatSelectionPrice: {seat_selection_price}")
            print(f"  - isSeatManuallySelected: {is_seat_manually_selected}")
            
            ticket = Ticket(
                purchaseDate=datetime.now(),
                ticketClass=ticket_class,
                idPassenger=passenger.id,
                idFlight=flight_id,
                passengerFirstName=passenger_first_name,
                passengerLastName=passenger_last_name,
                seatSelectionPrice=seat_selection_price,
                isSeatManuallySelected=is_seat_manually_selected
            )
            db.session.add(ticket)
            db.session.flush()  # Per ottenere l'ID del biglietto
            
            print(f"DEBUG PURCHASE - Created ticket with ID: {ticket.id}")
            print(f"DEBUG PURCHASE - Ticket object ticketClass after creation: '{ticket.ticketClass}'")
            
            # Assegna il posto se specificato o automaticamente
            print(f"DEBUG PURCHASE - assignedSeatId from data: {assigned_seat_id}")
            print(f"DEBUG PURCHASE - passenger_data keys: {list(passenger_data.keys())}")
            
            seat_id = None
            if 'assignedSeatId' in passenger_data and passenger_data['assignedSeatId'] and passenger_data['assignedSeatId'] != -1:
                # Posto scelto manualmente
                seat_id = passenger_data['assignedSeatId']
                print(f"DEBUG PURCHASE - Attempting to book manually selected seat ID: {seat_id}")
                
                # Prenota il posto
                booked_seat = BookedSeat(
                    idSeat=seat_id,
                    idTicket=ticket.id
                )
                db.session.add(booked_seat)
                print(f"DEBUG PURCHASE - Successfully booked manually selected seat {seat_id} for ticket {ticket.id}")
            
            elif passenger_data.get('assignedSeatId') == -1 or not passenger_data.get('assignedSeatId'):
                # Assegnazione automatica
                print("DEBUG PURCHASE - Automatic seat assignment requested")
                
                # Ottieni la classe del biglietto per filtrare i posti
                ticket_class = passenger_data.get('ticketClass', 'Economy').lower()
                if ticket_class == 'economy':
                    seat_class_filter = 'economy'
                elif ticket_class == 'business':
                    seat_class_filter = 'business'
                elif ticket_class == 'first' or ticket_class == 'first class':
                    seat_class_filter = 'first'
                else:
                    seat_class_filter = 'economy'  # Default
                
                print(f"DEBUG PURCHASE - Looking for available seat in class: {seat_class_filter}")
                
                # Trova tutti i posti disponibili della classe giusta
                available_seats = db.session.query(Seat).join(Airplane).join(Flight).filter(
                    Flight.id == flight_id,
                    Seat.seatClass == seat_class_filter,
                    ~Seat.id.in_(
                        db.session.query(BookedSeat.idSeat).filter(BookedSeat.idTicket.in_(
                            db.session.query(Ticket.id).filter(Ticket.idFlight == flight_id)
                        ))
                    )
                ).all()
                
                print(f"DEBUG PURCHASE - Found {len(available_seats)} available seats in {seat_class_filter} class")
                
                if available_seats:
                    # Seleziona un posto casuale tra quelli disponibili
                    import random
                    selected_seat = random.choice(available_seats)
                    seat_id = selected_seat.id
                    
                    booked_seat = BookedSeat(
                        idSeat=seat_id,
                        idTicket=ticket.id
                    )
                    db.session.add(booked_seat)
                    print(f"DEBUG PURCHASE - Successfully randomly assigned seat {seat_id} (row: {selected_seat.rowNumber}{selected_seat.seatLetter}, class: {seat_class_filter}) for ticket {ticket.id}")
                    print(f"DEBUG PURCHASE - Seat details: Row {selected_seat.rowNumber}, Letter {selected_seat.seatLetter}, HasMoreSpace: {selected_seat.hasMoreSpace}")
                else:
                    print(f"DEBUG PURCHASE - No available seats in {seat_class_filter} class, ticket will have no seat assigned")
            
            else:
                print("DEBUG PURCHASE - No seat assignment requested")
            
            # Aggiungi gli extra selezionati
            if 'selectedExtras' in passenger_data and passenger_data['selectedExtras']:
                for extra_id_str, is_selected in passenger_data['selectedExtras'].items():
                    if is_selected:
                        extra_id = int(extra_id_str)
                        extra = Extra.query.get(extra_id)
                        
                        if extra:
                            extra_price = get_extra_price(extra_id, flight_id)
                            ticket_extra = TicketExtra(
                                idTicket=ticket.id,
                                idExtra=extra_id,
                                price=extra_price
                            )
                            db.session.add(ticket_extra)
            
            # Aggiungi il biglietto alla lista dei biglietti creati
            ticket_data = {
                'id': ticket.id,
                'passenger': {
                    'firstName': passenger_data['firstName'],
                    'lastName': passenger_data['lastName'],
                    'email': passenger.email
                },
                'ticketClass': ticket.ticketClass,
                'purchaseDate': ticket.purchaseDate.isoformat(),
                'flightId': flight_id,
                'seatId': seat_id,  # Usa l'ID del posto assegnato (manualmente o automaticamente)
                'selectedExtras': list(passenger_data.get('selectedExtras', {}).keys()) if passenger_data.get('selectedExtras') else []
            }
            created_tickets.append(ticket_data)
        
        # Commit di tutte le operazioni con gestione errori DB (trigger/constraint)
        try:
            db.session.commit()
        except (IntegrityError, InternalError) as e:
            db.session.rollback()
            msg = str(getattr(e, 'orig', e))
            # Mappa messaggi trigger a risposte user-friendly
            if 'già prenotato' in msg:
                return jsonify({'error': 'Il posto selezionato è già prenotato per questo volo'}), 400
            if 'non appartiene all\'aeromobile del volo' in msg or 'non appartiene all\'aeromobile' in msg:
                return jsonify({'error': 'Il posto selezionato non appartiene all\'aeromobile di questo volo'}), 400
            # Fallback generico
            return jsonify({'error': 'Errore di integrità dati durante la prenotazione', 'details': msg}), 400
        
        print(f"\n=== POST-COMMIT VERIFICATION ===")
        # Verifichiamo che i biglietti siano stati salvati correttamente
        for created_ticket in created_tickets:
            saved_ticket = Ticket.query.get(created_ticket['id'])
            if saved_ticket:
                print(f"Ticket {saved_ticket.id} saved with class: '{saved_ticket.ticketClass}'")
            else:
                print(f"ERROR: Ticket {created_ticket['id']} not found after commit!")
        print("================================")
        
        return jsonify({
            'message': 'Biglietti acquistati con successo',
            'tickets': created_tickets,
            'totalAmount': total_amount,
            'paymentStatus': 'completed',
            'transactionId': f'TXN_{datetime.now().strftime("%Y%m%d%H%M%S")}_{flight_id}'
        }), 201
        
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': 'Errore durante l\'acquisto dei biglietti: ' + str(e)}), 500

@routes_bp.route('/tickets/purchase', methods=['OPTIONS'])
def handle_purchase_tickets_preflight():
    return create_preflight_response()

@routes_bp.route('/tickets/passenger/<int:passenger_id>', methods=['GET'])
@jwt_required()
def get_passenger_tickets(passenger_id):
    try:
        # Ottieni l'email dall'identità del token JWT
        current_user_email = get_jwt_identity()
        
        # Verifica che il passeggero richiesto corrisponda all'utente autenticato
        passenger = Passenger.query.get(passenger_id)
        if not passenger:
            return jsonify({'error': 'Passeggero non trovato'}), 404
            
        if passenger.email != current_user_email:
            return jsonify({'error': 'Non autorizzato ad accedere a questi biglietti'}), 403
        
        # Recupera tutti i biglietti del passeggero
        tickets = Ticket.query.filter_by(idPassenger=passenger_id).all()
        
        tickets_data = []
        for ticket in tickets:
            # Recupera i dati del volo
            flight = Flight.query.get(ticket.idFlight)
            departure_airport = None
            arrival_airport = None
            departure_city = None
            arrival_city = None
            if flight:
                route = Route.query.get(flight.idRoute) if flight.idRoute else None
                if route:
                    departure_city = City.query.get(route.departureCity)
                    arrival_city = City.query.get(route.arrivalCity)
                    # aeroporti di default per città
                    if departure_city:
                        departure_airport = db.session.execute(
                            db.select(Airport).where(Airport.idCity == departure_city.id).order_by(Airport.id.asc())
                        ).scalars().first()
                    if arrival_city:
                        arrival_airport = db.session.execute(
                            db.select(Airport).where(Airport.idCity == arrival_city.id).order_by(Airport.id.asc())
                        ).scalars().first()
            
            # Recupera il posto prenotato
            booked_seat = BookedSeat.query.filter_by(idTicket=ticket.id).first()
            seat_info = None
            if booked_seat:
                seat = Seat.query.get(booked_seat.idSeat)
                if seat:
                    seat_info = {
                        'id': seat.id,
                        'row': seat.rowNumber,
                        'column': seat.seatLetter,
                        'class': seat.seatClass
                    }
            
            # Recupera gli extra del biglietto
            ticket_extras = TicketExtra.query.filter_by(idTicket=ticket.id).all()
            extras_data = []
            for ticket_extra in ticket_extras:
                extra = Extra.query.get(ticket_extra.idExtra)
                if extra:
                    extras_data.append({
                        'id': extra.id,
                        'name': extra.name,
                        'description': extra.description,
                        'price': float(ticket_extra.price) if ticket_extra.price else 0.00
                    })
            
            ticket_data = {
                'id': ticket.id,
                'purchaseDate': ticket.purchaseDate.isoformat(),
                'ticketClass': ticket.ticketClass,
                'seatSelectionPrice': float(ticket.seatSelectionPrice) if ticket.seatSelectionPrice else 0.00,
                'isSeatManuallySelected': bool(ticket.isSeatManuallySelected) if hasattr(ticket, 'isSeatManuallySelected') else False,
                'flight': {
                    'id': flight.id,
                    'flightCode': flight.flightCode,
                    'departureRealTime': flight.departureRealTime.isoformat() if flight.departureRealTime else None,
                    'arrivalRealTime': flight.arrivalRealTime.isoformat() if flight.arrivalRealTime else None,
                    'route': {
                        'departureCityId': departure_city.id if departure_city else None,
                        'arrivalCityId': arrival_city.id if arrival_city else None,
                        'departureCityName': departure_city.name if departure_city else None,
                        'arrivalCityName': arrival_city.name if arrival_city else None,
                        'departureAirport': departure_airport.id if departure_airport else None,
                        'arrivalAirport': arrival_airport.id if arrival_airport else None,
                        'departureAirportName': departure_airport.name if departure_airport else None,
                        'arrivalAirportName': arrival_airport.name if arrival_airport else None
                    } if flight else None,
                    'departureAirportId': departure_airport.id if departure_airport else None,
                    'arrivalAirportId': arrival_airport.id if arrival_airport else None,
                    'departureAirportName': departure_airport.name if departure_airport else None,
                    'arrivalAirportName': arrival_airport.name if arrival_airport else None
                } if flight else None,
                'seat': seat_info,
                'extras': extras_data
            }
            # Aggiunge comodi alias per testatine elenco
            if departure_city or arrival_city:
                ticket_data['departure'] = f"{departure_city.name} ({departure_airport.name})" if (departure_city and departure_airport) else (departure_city.name if departure_city else 'Non disponibile')
                ticket_data['arrival'] = f"{arrival_city.name} ({arrival_airport.name})" if (arrival_city and arrival_airport) else (arrival_city.name if arrival_city else 'Non disponibile')
            tickets_data.append(ticket_data)
        
        return jsonify({
            'passenger': {
                'id': passenger.id,
                'firstName': passenger.firstName,
                'lastName': passenger.lastName,
                'email': passenger.email
            },
            'tickets': tickets_data
        }), 200
        
    except Exception as e:
        return jsonify({'error': 'Errore nel recupero dei biglietti: ' + str(e)}), 500

@routes_bp.route('/tickets/passenger/<int:passenger_id>', methods=['OPTIONS'])
def handle_passenger_tickets_preflight(passenger_id):
    return create_preflight_response()

@routes_bp.route('/tickets/<int:ticket_id>', methods=['GET'])
@jwt_required()
def get_ticket_details(ticket_id):
    try:
        # Ottieni l'email dall'identità del token JWT
        current_user_email = get_jwt_identity()
        
        # Recupera il biglietto
        ticket = Ticket.query.get(ticket_id)
        if not ticket:
            return jsonify({'error': 'Biglietto non trovato'}), 404
        
        # Verifica che il biglietto appartenga all'utente autenticato
        passenger = Passenger.query.get(ticket.idPassenger)
        if not passenger or passenger.email != current_user_email:
            return jsonify({'error': 'Non autorizzato ad accedere a questo biglietto'}), 403
        
        # Recupera i dati del volo
        flight = Flight.query.get(ticket.idFlight)
        departure_airport = None
        arrival_airport = None
        departure_city = None
        arrival_city = None
        if flight:
            route = Route.query.get(flight.idRoute) if flight.idRoute else None
            if route:
                departure_city = City.query.get(route.departureCity)
                arrival_city = City.query.get(route.arrivalCity)
                if departure_city:
                    departure_airport = db.session.execute(
                        db.select(Airport).where(Airport.idCity == departure_city.id).order_by(Airport.id.asc())
                    ).scalars().first()
                if arrival_city:
                    arrival_airport = db.session.execute(
                        db.select(Airport).where(Airport.idCity == arrival_city.id).order_by(Airport.id.asc())
                    ).scalars().first()
        
        # Recupera il posto prenotato
        booked_seat = BookedSeat.query.filter_by(idTicket=ticket.id).first()
        seat_info = None
        if booked_seat:
            seat = Seat.query.get(booked_seat.idSeat)
            if seat:
                seat_info = {
                    'id': seat.id,
                    'row': seat.rowNumber,
                    'column': seat.seatLetter,
                    'class': seat.seatClass
                }
        
        # Recupera gli extra del biglietto
        ticket_extras = TicketExtra.query.filter_by(idTicket=ticket.id).all()
        extras_data = []
        total_extras_price = 0
        for ticket_extra in ticket_extras:
            extra = Extra.query.get(ticket_extra.idExtra)
            if extra:
                extra_price = float(ticket_extra.price) if ticket_extra.price else 0.00
                total_extras_price += extra_price
                extras_data.append({
                    'id': extra.id,
                    'name': extra.name,
                    'description': extra.description,
                    'price': extra_price
                })
        
        ticket_data = {
            'id': ticket.id,
            'purchaseDate': ticket.purchaseDate.isoformat(),
            'ticketClass': ticket.ticketClass,
            'seatSelectionPrice': float(ticket.seatSelectionPrice) if ticket.seatSelectionPrice else 0.00,
            'isSeatManuallySelected': bool(ticket.isSeatManuallySelected) if hasattr(ticket, 'isSeatManuallySelected') else False,
            'passenger': {
                'id': passenger.id,
                'firstName': passenger.firstName,
                'lastName': passenger.lastName,
                'email': passenger.email
            },
            'flight': {
                'id': flight.id,
                'flightCode': flight.flightCode,
                'departureRealTime': flight.departureRealTime.isoformat() if flight.departureRealTime else None,
                'arrivalRealTime': flight.arrivalRealTime.isoformat() if flight.arrivalRealTime else None,
                'route': {
                    'departureCityId': departure_city.id if departure_city else None,
                    'arrivalCityId': arrival_city.id if arrival_city else None,
                    'departureCityName': departure_city.name if departure_city else None,
                    'arrivalCityName': arrival_city.name if arrival_city else None,
                    'departureAirport': departure_airport.id if departure_airport else None,
                    'arrivalAirport': arrival_airport.id if arrival_airport else None,
                    'departureAirportName': departure_airport.name if departure_airport else None,
                    'arrivalAirportName': arrival_airport.name if arrival_airport else None
                } if flight else None,
                'departureAirportId': departure_airport.id if departure_airport else None,
                'arrivalAirportId': arrival_airport.id if arrival_airport else None,
                'departureAirportName': departure_airport.name if departure_airport else None,
                'arrivalAirportName': arrival_airport.name if arrival_airport else None
            } if flight else None,
            'seat': seat_info,
            'extras': extras_data,
            'totalExtrasPrice': total_extras_price
        }
        # Alias per intestazioni
        if departure_city or arrival_city:
            ticket_data['departure'] = f"{departure_city.name} ({departure_airport.name})" if (departure_city and departure_airport) else (departure_city.name if departure_city else 'Non disponibile')
            ticket_data['arrival'] = f"{arrival_city.name} ({arrival_airport.name})" if (arrival_city and arrival_airport) else (arrival_city.name if arrival_city else 'Non disponibile')
        
        return jsonify(ticket_data), 200
        
    except Exception as e:
        return jsonify({'error': 'Errore nel recupero dei dettagli del biglietto: ' + str(e)}), 500

@routes_bp.route('/tickets/<int:ticket_id>', methods=['OPTIONS'])
def handle_ticket_details_preflight(ticket_id):
    return create_preflight_response()

@routes_bp.route('/get/tickets', methods=['GET'])
@jwt_required()
def get_user_tickets():
    """
    Recupera tutti i biglietti dell'utente autenticato
    """
    try:
        # Ottieni l'email dall'identità del token JWT
        current_user_email = get_jwt_identity()
        
        # Trova il passeggero dall'email
        passenger = Passenger.query.filter_by(email=current_user_email).first()
        if not passenger:
            return jsonify({'error': 'Passeggero non trovato'}), 404
        
        # Recupera tutti i biglietti del passeggero
        tickets = Ticket.query.filter_by(idPassenger=passenger.id).all()
        
        print(f"\n=== GET_USER_TICKETS DEBUG ===")
        print(f"Found {len(tickets)} tickets for passenger {passenger.id}")
        for ticket in tickets:
            print(f"Ticket {ticket.id}: class='{ticket.ticketClass}' (type: {type(ticket.ticketClass)})")
        print("==============================")
        
        tickets_data = []
        for ticket in tickets:
            # Recupera i dati del volo con relazioni
            flight = Flight.query.get(ticket.idFlight)
            flight_data = None
            price = 0.0
            departure_city = None
            arrival_city = None
            
            if flight:
                # Recupera la rotta e le città
                route = Route.query.get(flight.idRoute) if flight.idRoute else None
                if route:
                    departure_city = City.query.get(route.departureCity)
                    arrival_city = City.query.get(route.arrivalCity)
                # Recupera aeroporti di default per le città (primo disponibile)
                departure_airport = None
                arrival_airport = None
                if departure_city:
                    departure_airport = db.session.execute(
                        db.select(Airport).where(Airport.idCity == departure_city.id).order_by(Airport.id.asc())
                    ).scalars().first()
                if arrival_city:
                    arrival_airport = db.session.execute(
                        db.select(Airport).where(Airport.idCity == arrival_city.id).order_by(Airport.id.asc())
                    ).scalars().first()
                
                # Recupera l'aereo e la compagnia aerea
                airplane = Airplane.query.get(flight.idAirplane) if flight.idAirplane else None
                airline = None
                if airplane:
                    airline = Airline.query.get(airplane.idAirline)
                
                # Calcola il prezzo base in base alla classe
                ticket_class_lower = ticket.ticketClass.lower()
                print(f"DEBUG GET_TICKETS - Processing ticket {ticket.id}:")
                print(f"  - Original class: '{ticket.ticketClass}'")
                print(f"  - Lowercase class: '{ticket_class_lower}'")
                
                if ticket_class_lower == 'economy':
                    price = float(flight.economyPrice) if flight.economyPrice else 0.0
                    print(f"  - Matched 'economy', price: {price}")
                elif ticket_class_lower == 'business':
                    price = float(flight.businessPrice) if flight.businessPrice else 0.0
                    print(f"  - Matched 'business', price: {price}")
                elif ticket_class_lower in ['first class', 'first']:
                    price = float(flight.firstClassPrice) if flight.firstClassPrice else 0.0
                    print(f"  - Matched 'first class', price: {price}")
                else:
                    print(f"  - No match found for class '{ticket_class_lower}', price remains 0")
                
                flight_data = {
                    'id': flight.id,
                    'flightCode': flight.flightCode,
                    'departureRealTime': flight.departureRealTime.isoformat() if flight.departureRealTime else None,
                    'arrivalRealTime': flight.arrivalRealTime.isoformat() if flight.arrivalRealTime else None,
                    'economyPrice': float(flight.economyPrice) if flight.economyPrice else 0.0,
                    'businessPrice': float(flight.businessPrice) if flight.businessPrice else 0.0,
                    'firstClassPrice': float(flight.firstClassPrice) if flight.firstClassPrice else 0.0,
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
                    'airplane': {
                        'registration': airplane.registration,
                        'model': airplane.model
                    } if airplane else None,
                    'airline': {
                        'id': airline.id,
                        'name': airline.name,
                        'iataCode': airline.iataCode,
                        'icaoCode': airline.icaoCode
                    } if airline else None
                }
            
            # Recupera il posto prenotato
            booked_seat = BookedSeat.query.filter_by(idTicket=ticket.id).first()
            print(f"DEBUG - Ticket ID: {ticket.id}, BookedSeat: {booked_seat}")
            seat_info = None
            if booked_seat:
                print(f"DEBUG - BookedSeat found: idSeat={booked_seat.idSeat}")
                seat = Seat.query.get(booked_seat.idSeat)
                print(f"DEBUG - Seat query result: {seat}")
                if seat:
                    seat_info = {
                        'id': seat.id,
                        'rowNumber': seat.rowNumber,
                        'seatLetter': seat.seatLetter,
                        'hasMoreSpace': seat.hasMoreSpace,
                        'seatClass': seat.seatClass
                    }
                    print(f"DEBUG - Seat info created: {seat_info}")
                else:
                    print(f"DEBUG - No seat found for ID: {booked_seat.idSeat}")
            else:
                print(f"DEBUG - No booked seat found for ticket: {ticket.id}")
            
            # Recupera gli extra del biglietto
            ticket_extras = TicketExtra.query.filter_by(idTicket=ticket.id).all()
            extras_data = []
            total_extras_price = 0
            for ticket_extra in ticket_extras:
                extra = Extra.query.get(ticket_extra.idExtra)
                if extra:
                    extra_price = float(ticket_extra.price) if ticket_extra.price else 0.00
                    total_extras_price += extra_price
                    extras_data.append({
                        'id': extra.id,
                        'name': extra.name,
                        'description': extra.description,
                        'price': extra_price
                    })
            
            # Crea campi testata con aeroporti se disponibili
            header_departure = departure_city.name if departure_city else 'Non disponibile'
            header_arrival = arrival_city.name if arrival_city else 'Non disponibile'
            if 'route' in (flight_data or {}) and flight_data['route']:
                dep_name = flight_data['route'].get('departureAirportName')
                arr_name = flight_data['route'].get('arrivalAirportName')
                if dep_name:
                    header_departure = f"{header_departure} ({dep_name})"
                if arr_name:
                    header_arrival = f"{header_arrival} ({arr_name})"

            ticket_data = {
                'id': ticket.id,
                'flightCode': flight.flightCode if flight else None,
                'purchaseDate': ticket.purchaseDate.isoformat(),
                'ticketClass': ticket.ticketClass,
                'price': price,
                'seatSelectionPrice': float(ticket.seatSelectionPrice) if ticket.seatSelectionPrice else 0.00,
                'isSeatManuallySelected': bool(ticket.isSeatManuallySelected) if hasattr(ticket, 'isSeatManuallySelected') else False,
                'departure': header_departure,
                'arrival': header_arrival, 
                'departureRealTime': flight.departureRealTime.isoformat() if flight and flight.departureRealTime else None,
                'arrivalRealTime': flight.arrivalRealTime.isoformat() if flight and flight.arrivalRealTime else None,
                'status': 'upcoming',  # Calcola lo stato basandosi sulla data
                'flight': flight_data,
                'seat': seat_info,
                'extras': extras_data,
                'totalExtrasPrice': total_extras_price,
                'passengerFirstName': ticket.passengerFirstName,  # Nome del passeggero che viaggia
                'passengerLastName': ticket.passengerLastName      # Cognome del passeggero che viaggia
            }
            
            print(f"DEBUG GET_TICKETS - Ticket {ticket.id}: class='{ticket.ticketClass}', price={price}")
            tickets_data.append(ticket_data)
        
        return jsonify({
            'passenger': {
                'id': passenger.id,
                'firstName': passenger.firstName,
                'lastName': passenger.lastName,
                'email': passenger.email
            },
            'tickets': tickets_data
        }), 200
        
    except Exception as e:
        return jsonify({'error': 'Errore nel recupero dei biglietti: ' + str(e)}), 500

@routes_bp.route('/get/tickets', methods=['OPTIONS'])
def handle_get_tickets_preflight():
    return create_preflight_response()


@routes_bp.route('/tickets/purchase-stopover', methods=['POST'])
@jwt_required()
def purchase_stopover_tickets():
    """
    Acquisto atomico per voli con scalo: crea 2 biglietti per passeggero.
    Supporta selezione manuale/automatica del posto per ciascun volo e extra per volo.
    Struttura attesa:
    {
      passengers: [{
        firstName, lastName,
        firstFlight: { ticketClass, assignedSeatId|-1, isSeatManuallySelected, seatSelectionPrice, selectedExtras: number[]|{id:bool} },
        secondFlight: { ... }
      }],
      stopoverData: { firstFlightId, secondFlightId },
      paymentDetails: { cardNumber, cardHolderName, totalAmount }
    }
    """
    try:
        print("=== STOPOVER TICKET PURCHASE DEBUG ===")
        print(f"Request headers: {dict(request.headers)}")
        
        current_user_email = get_jwt_identity()
        print(f"Current user email from JWT: {current_user_email}")
        
        data = request.get_json()
        print(f"=== FULL STOPOVER REQUEST DATA ===")
        print(f"Request data: {data}")
        
        # Validazione dei dati richiesti per voli con scalo
        required_fields = ['passengers', 'paymentDetails', 'stopoverData']
        for field in required_fields:
            if field not in data:
                print(f"Missing required field: {field}")
                return jsonify({'error': f'Il campo {field} è obbligatorio per voli con scalo'}), 400
        
        passengers_data = data['passengers']
        payment_details = data['paymentDetails']
        stopover_data = data['stopoverData']
        billing_address = data.get('billingAddress', {})
        
        # Estrai gli ID dei voli
        first_flight_id = stopover_data.get('firstFlightId')
        second_flight_id = stopover_data.get('secondFlightId')
        
        if not first_flight_id or not second_flight_id:
            return jsonify({'error': 'Gli ID di entrambi i voli sono obbligatori'}), 400
        
        # Verifica che entrambi i voli esistano
        first_flight = Flight.query.get(first_flight_id)
        second_flight = Flight.query.get(second_flight_id)
        
        if not first_flight:
            return jsonify({'error': 'Primo volo non trovato'}), 404
        if not second_flight:
            return jsonify({'error': 'Secondo volo non trovato'}), 404
        
        print(f"📍 STOPOVER DEBUG - Primo volo: {first_flight_id}, Secondo volo: {second_flight_id}")
        
        # Lista per tenere traccia di tutti i biglietti creati
        all_created_tickets = []
        
        # Simula il processamento del pagamento
        total_amount = payment_details.get('totalAmount', 0)
        card_number = payment_details.get('cardNumber', '')
        card_holder_name = payment_details.get('cardHolderName', '')
        
        # Validazione base del pagamento
        if not card_number or len(card_number) != 16:
            return jsonify({'error': 'Numero di carta non valido'}), 400
        
        if not card_holder_name:
            return jsonify({'error': 'Nome del titolare della carta richiesto'}), 400
        
        # Trova il passeggero dall'email dell'utente autenticato
        passenger = Passenger.query.filter_by(email=current_user_email).first()
        if not passenger:
            return jsonify({'error': 'Utente non trovato. Effettua il login.'}), 404
        
        # Crea i biglietti per ogni passeggero su entrambi i voli
        for i, passenger_data in enumerate(passengers_data):
            print(f"\n=== PROCESSING STOPOVER PASSENGER {i} ===")
            print(f"STOPOVER DEBUG - Processing passenger data: {passenger_data}")
            
            # Ottieni i nomi del passeggero dai dati inviati
            passenger_first_name = passenger_data.get('firstName', '')
            passenger_last_name = passenger_data.get('lastName', '')
            
            if not passenger_first_name or not passenger_last_name:
                return jsonify({'error': 'Nome e cognome del passeggero sono obbligatori'}), 400
            
            # Dati per volo 1 e 2 (supporto per scelte per-volo)
            first_pf = (passenger_data.get('firstFlight') or {})
            second_pf = (passenger_data.get('secondFlight') or {})

            def normalize_class(value, default_='Economy'):
                if not value:
                    value = default_
                v = str(value).lower()
                if v == 'economy':
                    return 'Economy'
                if v == 'business':
                    return 'Business'
                if v in ['first', 'first class', 'firstclass']:
                    return 'First Class'
                return 'Economy'

            # Funzione helper per creare un biglietto per un volo specifico
            def create_flight_ticket(flight_id, flight_name, pf_data):
                print(f"🎫 STOPOVER DEBUG - Creando biglietto per {flight_name} (ID: {flight_id})")
                # Classe per-volo
                ticket_class = normalize_class(pf_data.get('ticketClass'))
                is_seat_manually_selected = bool(pf_data.get('isSeatManuallySelected', False))
                seat_selection_price = float(pf_data.get('seatSelectionPrice', 0.00))

                ticket = Ticket(
                    purchaseDate=datetime.now(),
                    ticketClass=ticket_class,
                    idPassenger=passenger.id,
                    idFlight=flight_id,
                    passengerFirstName=passenger_first_name,
                    passengerLastName=passenger_last_name,
                    seatSelectionPrice=seat_selection_price,
                    isSeatManuallySelected=is_seat_manually_selected
                )
                db.session.add(ticket)
                db.session.flush()  # Per ottenere l'ID del biglietto
                
                print(f"🎫 STOPOVER DEBUG - Creato biglietto {flight_name} con ID: {ticket.id}")
                
                # Assegnazione posto: manuale se assegnato, altrimenti automatica
                seat_id = None
                assigned_seat_id = pf_data.get('assignedSeatId')
                if assigned_seat_id is not None and assigned_seat_id != -1:
                    seat_id = int(assigned_seat_id)
                    booked_seat = BookedSeat(
                        idSeat=seat_id,
                        idTicket=ticket.id
                    )
                    db.session.add(booked_seat)
                    print(f"🪑 STOPOVER DEBUG - Posto manuale assegnato per {flight_name}: {seat_id}")
                else:
                    print(f"🪑 STOPOVER DEBUG - Assegnazione automatica posto per {flight_name}")
                    seat_class_filter = ticket_class.lower()
                    if seat_class_filter == 'first class':
                        seat_class_filter = 'first'
                    available_seats = db.session.query(Seat).join(Airplane).join(Flight).filter(
                        Flight.id == flight_id,
                        Seat.seatClass == seat_class_filter,
                        ~Seat.id.in_(
                            db.session.query(BookedSeat.idSeat).filter(BookedSeat.idTicket.in_(
                                db.session.query(Ticket.id).filter(Ticket.idFlight == flight_id)
                            ))
                        )
                    ).all()
                    if available_seats:
                        import random
                        selected_seat = random.choice(available_seats)
                        seat_id = selected_seat.id
                        db.session.add(BookedSeat(idSeat=seat_id, idTicket=ticket.id))
                        print(f"🪑 STOPOVER DEBUG - Posto auto assegnato per {flight_name}: {seat_id} (row: {selected_seat.rowNumber}{selected_seat.seatLetter})")
                    else:
                        print(f"⚠️ STOPOVER DEBUG - Nessun posto disponibile per {flight_name}")
                
                # Aggiungi gli extra selezionati
                sel_ex = pf_data.get('selectedExtras')
                selected_ids = []
                if isinstance(sel_ex, dict):
                    selected_ids = [int(k) for k, v in sel_ex.items() if v]
                elif isinstance(sel_ex, list):
                    selected_ids = [int(x) for x in sel_ex]
                if selected_ids:
                    for extra_id in selected_ids:
                        extra = Extra.query.get(extra_id)
                        if extra:
                            extra_price = get_extra_price(extra_id, flight_id)
                            db.session.add(TicketExtra(idTicket=ticket.id, idExtra=extra_id, price=extra_price))
                            print(f"➕ STOPOVER DEBUG - Extra aggiunto a {flight_name}: {extra.name} (€{extra_price})")
                
                # Prepara i dati del biglietto per la risposta
                ticket_data = {
                    'id': ticket.id,
                    'passenger': {
                        'firstName': passenger_first_name,
                        'lastName': passenger_last_name,
                        'email': passenger.email
                    },
                    'ticketClass': ticket.ticketClass,
                    'purchaseDate': ticket.purchaseDate.isoformat(),
                    'flightId': flight_id,
                    'flightName': flight_name,
                    'seatId': seat_id,
                    'selectedExtras': selected_ids
                }
                
                return ticket_data
            
            # Crea biglietto per il primo volo
            first_ticket_data = create_flight_ticket(first_flight_id, "primo volo", first_pf)
            all_created_tickets.append(first_ticket_data)
            
            # Crea biglietto per il secondo volo
            second_ticket_data = create_flight_ticket(second_flight_id, "secondo volo", second_pf)
            all_created_tickets.append(second_ticket_data)
        
        # Commit di tutte le operazioni con gestione errori DB (trigger/constraint)
        try:
            db.session.commit()
        except (IntegrityError, InternalError) as e:
            db.session.rollback()
            msg = str(getattr(e, 'orig', e))
            if 'già prenotato' in msg:
                return jsonify({'error': 'Uno o più posti selezionati sono già prenotati per uno dei voli'}), 400
            if 'non appartiene all\'aeromobile del volo' in msg or 'non appartiene all\'aeromobile' in msg:
                return jsonify({'error': 'Uno o più posti selezionati non appartengono all\'aeromobile del relativo volo'}), 400
            return jsonify({'error': 'Errore di integrità dati durante la prenotazione con scalo', 'details': msg}), 400
        
        print(f"\n=== STOPOVER POST-COMMIT VERIFICATION ===")
        print(f"Totale biglietti creati: {len(all_created_tickets)}")
        for created_ticket in all_created_tickets:
            saved_ticket = Ticket.query.get(created_ticket['id'])
            if saved_ticket:
                print(f"Biglietto {saved_ticket.id} salvato per {created_ticket['flightName']} con classe: '{saved_ticket.ticketClass}'")
            else:
                print(f"ERRORE: Biglietto {created_ticket['id']} non trovato dopo commit!")
        print("=======================================")
        
        return jsonify({
            'message': f'Biglietti con scalo acquistati con successo! Creati {len(all_created_tickets)} biglietti per {len(passengers_data)} passeggeri',
            'tickets': all_created_tickets,
            'totalAmount': total_amount,
            'paymentStatus': 'completed',
            'transactionId': f'STOPOVER_TXN_{datetime.now().strftime("%Y%m%d%H%M%S")}_{first_flight_id}_{second_flight_id}',
            'stopoverInfo': {
                'firstFlightId': first_flight_id,
                'secondFlightId': second_flight_id,
                'ticketsPerFlight': len(passengers_data)
            }
        }), 201
        
    except Exception as e:
        db.session.rollback()
        print(f"❌ ERRORE nell'acquisto biglietti con scalo: {str(e)}")
        return jsonify({'error': 'Errore durante l\'acquisto dei biglietti con scalo: ' + str(e)}), 500

@routes_bp.route('/tickets/purchase-stopover', methods=['OPTIONS'])
def handle_purchase_stopover_tickets_preflight():
    return create_preflight_response()
