from flask import request, jsonify
from database import db, City, Airport
from .blueprint import routes_bp, create_preflight_response

# Endpoint pubblico per le città (senza autenticazione)
@routes_bp.route('/public/cities', methods=['GET'])
def get_public_cities():
    try:
        # Recupera il parametro di ricerca opzionale
        search = request.args.get('search', '').strip()
        
        print(f"🏙️ BACKEND CITIES - Ricerca città con query: '{search}'")
        
        # Query base per tutte le città
        query = City.query
        
        # Se c'è un parametro di ricerca, filtra per nome
        if search:
            query = query.filter(City.name.ilike(f'%{search}%'))
        
        # Ottieni tutte le città corrispondenti
        cities = query.order_by(City.name).all()
        
        print(f"📊 BACKEND CITIES - Trovate {len(cities)} città")
        
        # Prepara i dati di risposta
        cities_data = []
        for city in cities:
            # Recupera un aeroporto "di default" (il primo per ID) per la città, se esiste
            airport = db.session.execute(
                db.select(Airport).where(Airport.idCity == city.id).order_by(Airport.id.asc())
            ).scalars().first()

            cities_data.append({
                'id': city.id,
                'name': city.name,
                'airportName': airport.name if airport else None
            })
            if airport:
                print(f"  - {city.name} (aeroporto: {airport.name})")
            else:
                print(f"  - {city.name} (nessun aeroporto trovato)")
        
        return jsonify(cities_data), 200
    except Exception as e:
        print(f"❌ BACKEND CITIES - Errore: {str(e)}")
        return jsonify({'error': 'Errore nel recupero delle città: ' + str(e)}), 500

@routes_bp.route('/public/cities', methods=['OPTIONS'])
def handle_public_cities_preflight():
    return create_preflight_response()

@routes_bp.route('/cities', methods=['GET'])
def get_cities():
    try:
        search = request.args.get('search', '').strip()
        
        if search:
            # Cerca città che contengono il termine di ricerca (case insensitive)
            cities = City.query.filter(City.name.ilike(f'%{search}%')).all()
        else:
            # Recupera tutte le città
            cities = City.query.all()
        
        cities_data = []
        for city in cities:
            airport = db.session.execute(
                db.select(Airport).where(Airport.idCity == city.id).order_by(Airport.id.asc())
            ).scalars().first()
            cities_data.append({
                'id': city.id,
                'name': city.name,
                'code': '', # Nel database non abbiamo un codice per le città, quindi lasciamo vuoto
                'airportName': airport.name if airport else None
            })
        
        return jsonify(cities_data), 200
    except Exception as e:
        return jsonify({'error': 'Errore nel recupero delle città: ' + str(e)}), 500

@routes_bp.route('/cities', methods=['OPTIONS'])
def handle_cities_preflight():
    return create_preflight_response()

# Endpoint per aggiungere una nuova città
@routes_bp.route('/cities', methods=['POST'])
def add_city():
    try:
        data = request.get_json()
        
        # Verifica se la città esiste già
        existing_city = City.query.filter_by(name=data['name']).first()
        if existing_city:
            return jsonify({'error': 'Una città con questo nome esiste già'}), 400
            
        # Crea la nuova città
        new_city = City(name=data['name'])
        
        db.session.add(new_city)
        db.session.commit()
        
        return jsonify({
            'id': new_city.id,
            'name': new_city.name
        }), 201
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': str(e)}), 500

    try:
        data = request.get_json()
        
        # Verifica se la città esiste già
        existing_city = City.query.filter_by(name=data['name']).first()
        if existing_city:
            return jsonify({'error': 'Una città con questo nome esiste già'}), 400
            
        # Crea la nuova città
        new_city = City(name=data['name'])
        
        db.session.add(new_city)
        db.session.commit()
        
        return jsonify({
            'id': new_city.id,
            'name': new_city.name
        }), 201
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': str(e)}), 500
