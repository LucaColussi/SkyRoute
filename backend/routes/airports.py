from flask import request, jsonify
from database import db, Airport, City
from .blueprint import routes_bp, create_preflight_response

# Endpoint per ottenere tutti gli aeroporti
@routes_bp.route('/airports', methods=['GET'])
def get_airports():
    try:
        airports = db.session.query(
            Airport, City.name.label('city_name')
        ).join(
            City, Airport.idCity == City.id
        ).all()
        
        airports_data = []
        for airport, city_name in airports:
            airport_data = {
                'id': airport.id,
                'name': airport.name,
                'idCity': airport.idCity,
                'cityName': city_name
            }
            airports_data.append(airport_data)
            
        return jsonify(airports_data), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@routes_bp.route('/airports', methods=['OPTIONS'])
def handle_airports_preflight():
    return create_preflight_response()

# Endpoint per aggiungere un nuovo aeroporto
@routes_bp.route('/airports', methods=['POST'])
def add_airport():
    try:
        data = request.get_json()
        
        # Verifica se la città esiste
        city = City.query.get(data['idCity'])
        if not city:
            return jsonify({'error': 'La città specificata non esiste'}), 404
            
        # Crea il nuovo aeroporto
        new_airport = Airport(
            name=data['name'],
            idCity=data['idCity']
        )
        
        db.session.add(new_airport)
        db.session.commit()
        
        return jsonify({
            'id': new_airport.id,
            'name': new_airport.name,
            'idCity': new_airport.idCity,
            'cityName': city.name
        }), 201
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': str(e)}), 500


# Endpoint per ottenere gli aeroporti di una specifica città
@routes_bp.route('/cities/<int:city_id>/airports', methods=['GET'])
def get_city_airports(city_id):
    try:
        # Verifica se la città esiste
        city = City.query.get(city_id)
        if not city:
            return jsonify({'error': 'La città specificata non esiste'}), 404
            
        airports = Airport.query.filter_by(idCity=city_id).all()
        
        airports_data = []
        for airport in airports:
            airport_data = {
                'id': airport.id,
                'name': airport.name,
                'idCity': airport.idCity,
                'cityName': city.name
            }
            airports_data.append(airport_data)
            
        return jsonify(airports_data), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@routes_bp.route('/cities/<int:city_id>/airports', methods=['OPTIONS'])
def handle_city_airports_preflight(city_id):
    return create_preflight_response()