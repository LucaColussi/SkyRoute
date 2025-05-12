from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity

# Creazione del Blueprint per le route
routes_bp = Blueprint('routes', __name__)

# Funzione di utilità per la gestione delle risposte CORS options
def create_preflight_response():
    response = jsonify({'message': 'preflight accepted'})
    return response, 200 