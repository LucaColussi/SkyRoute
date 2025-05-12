from flask import request, jsonify
from database import db, City
from .blueprint import routes_bp, create_preflight_response

@routes_bp.route('/cities', methods=['GET'])
def get_cities():
    try:
        # Recupera tutte le città
        cities = City.query.all()
        
        cities_data = []
        for city in cities:
            cities_data.append({
                'id': city.id,
                'name': city.name,
                'code': '' # Nel database non abbiamo un codice per le città, quindi lasciamo vuoto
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