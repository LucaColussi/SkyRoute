from flask import request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from database import db, Ticket, TicketExtra, BookedSeat, Passenger, Flight, Extra, Seat, AirlineExtra, AirportExtra
from datetime import datetime
from .blueprint import routes_bp, create_preflight_response

def get_extra_price(extra_id, flight_id=None):
    """
    Ottiene il prezzo di un extra basandosi sul tipo e sul contesto.
    Per gli extra delle compagnie aeree, cerca nella tabella AirlineExtra.
    Per gli extra degli aeroporti, cerca nella tabella AirportExtra.
    """
    extra = Extra.query.get(extra_id)
    if not extra:
        return 0.00
    
    # Se è un extra della compagnia aerea
    if extra.type == 'airline':
        # Dobbiamo ottenere l'airline dal volo
        if flight_id:
            flight = Flight.query.get(flight_id)
            if flight:
                # Qui dovremmo recuperare l'airline dall'aeroplano del volo
                # Per ora usiamo un valore di default o la prima associazione trovata
                airline_extra = AirlineExtra.query.filter_by(idExtra=extra_id).first()
                if airline_extra:
                    return float(airline_extra.price) if airline_extra.price else 0.00
    
    # Se è un extra dell'aeroporto
    elif extra.type == 'airport':
        airport_extra = AirportExtra.query.filter_by(idExtra=extra_id).first()
        if airport_extra:
            return float(airport_extra.price) if airport_extra.price else 0.00
    
    # Prezzo di default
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
        print(f"Request data: {data}")
        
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
        for passenger_data in passengers_data:
            # Ottieni l'email dell'utente autenticato dal token JWT
            current_user_email = get_jwt_identity()
            
            # Trova il passeggero dall'email dell'utente autenticato
            passenger = Passenger.query.filter_by(email=current_user_email).first()
            
            if not passenger:
                return jsonify({'error': 'Utente non trovato. Effettua il login.'}), 404
            
            # Determina la classe del biglietto
            ticket_class = passenger_data.get('type', 'Economy')
            if ticket_class not in ['Economy', 'Business', 'First Class']:
                ticket_class = 'Economy'
            
            # Crea il biglietto
            ticket = Ticket(
                purchaseDate=datetime.now(),
                ticketClass=ticket_class,
                idPassenger=passenger.id,
                idFlight=flight_id
            )
            db.session.add(ticket)
            db.session.flush()  # Per ottenere l'ID del biglietto
            
            # Assegna il posto se specificato
            if 'assignedSeatId' in passenger_data and passenger_data['assignedSeatId']:
                seat_id = passenger_data['assignedSeatId']
                
                # Verifica che il posto non sia già prenotato
                existing_booking = BookedSeat.query.filter_by(idSeat=seat_id).first()
                if existing_booking:
                    db.session.rollback()
                    return jsonify({'error': f'Il posto {seat_id} è già prenotato'}), 400
                
                # Prenota il posto
                booked_seat = BookedSeat(
                    idSeat=seat_id,
                    idTicket=ticket.id
                )
                db.session.add(booked_seat)
            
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
                'seatId': passenger_data.get('assignedSeatId'),
                'selectedExtras': list(passenger_data.get('selectedExtras', {}).keys()) if passenger_data.get('selectedExtras') else []
            }
            created_tickets.append(ticket_data)
        
        # Commit di tutte le operazioni
        db.session.commit()
        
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
                'flight': {
                    'id': flight.id,
                    'flightCode': flight.flightCode,
                    'departureRealTime': flight.departureRealTime.isoformat() if flight.departureRealTime else None,
                    'arrivalRealTime': flight.arrivalRealTime.isoformat() if flight.arrivalRealTime else None
                } if flight else None,
                'seat': seat_info,
                'extras': extras_data
            }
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
                'arrivalRealTime': flight.arrivalRealTime.isoformat() if flight.arrivalRealTime else None
            } if flight else None,
            'seat': seat_info,
            'extras': extras_data,
            'totalExtrasPrice': total_extras_price
        }
        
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
        
        tickets_data = []
        for ticket in tickets:
            # Recupera i dati del volo
            flight = Flight.query.get(ticket.idFlight)
            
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
                'flight': {
                    'id': flight.id,
                    'flightCode': flight.flightCode,
                    'departureRealTime': flight.departureRealTime.isoformat() if flight.departureRealTime else None,
                    'arrivalRealTime': flight.arrivalRealTime.isoformat() if flight.arrivalRealTime else None
                } if flight else None,
                'seat': seat_info,
                'extras': extras_data,
                'totalExtrasPrice': total_extras_price
            }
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
