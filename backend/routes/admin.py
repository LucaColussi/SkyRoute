from flask import request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from .blueprint import routes_bp, create_preflight_response
from database import db, Passenger, Ticket, TicketExtra, BookedSeat, Booking


def _require_admin():
    """Utility: ensure current JWT identity is an admin passenger."""
    current_email = get_jwt_identity()
    admin = Passenger.query.filter_by(email=current_email, isAdmin=True).first()
    return admin is not None


@routes_bp.route('/admin/users/<string:email>', methods=['DELETE'])
@jwt_required()
def admin_delete_user(email: str):
    try:
        # Check admin privileges
        if not _require_admin():
            return jsonify({'error': 'Accesso negato: privilegi admin richiesti'}), 403

        # Cannot delete another admin (safety)
        passenger = Passenger.query.filter_by(email=email).first()
        if not passenger:
            return jsonify({'message': 'Utente non trovato', 'deleted': False}), 404

        if passenger.isAdmin:
            return jsonify({'error': 'Non è possibile eliminare un utente admin'}), 400

        # Gather tickets of the passenger
        tickets = Ticket.query.filter_by(idPassenger=passenger.id).all()
        ticket_ids = [t.id for t in tickets]

        # Delete relations in correct order
        deleted = {
            'bookedSeats': 0,
            'ticketExtras': 0,
            'tickets': 0,
            'bookings': 0,
            'passenger': 0
        }

        if ticket_ids:
            deleted['bookedSeats'] = BookedSeat.query.filter(BookedSeat.idTicket.in_(ticket_ids)).delete(synchronize_session=False)
            deleted['ticketExtras'] = TicketExtra.query.filter(TicketExtra.idTicket.in_(ticket_ids)).delete(synchronize_session=False)
            deleted['tickets'] = Ticket.query.filter(Ticket.id.in_(ticket_ids)).delete(synchronize_session=False)

        # Delete bookings of the passenger
        deleted['bookings'] = Booking.query.filter_by(idPassenger=passenger.id).delete(synchronize_session=False)

        # Finally delete passenger
        db.session.delete(passenger)
        deleted['passenger'] = 1

        db.session.commit()

        return jsonify({'message': 'Utente eliminato con successo', 'deleted': True, 'counts': deleted}), 200
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': f'Errore durante l\'eliminazione: {str(e)}'}), 500


@routes_bp.route('/admin/users/<string:email>/exists', methods=['GET'])
@jwt_required()
def admin_user_exists(email: str):
    try:
        if not _require_admin():
            return jsonify({'error': 'Accesso negato: privilegi admin richiesti'}), 403
        exists = Passenger.query.filter_by(email=email).first() is not None
        return jsonify({'email': email, 'exists': exists}), 200
    except Exception as e:
        return jsonify({'error': f'Errore durante la verifica: {str(e)}'}), 500


@routes_bp.route('/admin/users/<string:email>', methods=['OPTIONS'])
def handle_admin_user_delete_preflight(email: str):
    return create_preflight_response()


@routes_bp.route('/admin/users/<string:email>/exists', methods=['OPTIONS'])
def handle_admin_user_exists_preflight(email: str):
    return create_preflight_response()

