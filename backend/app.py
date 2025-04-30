from flask import Flask
from database import db, init_db, populate_db

app = Flask(__name__)
app.config['SQLALCHEMY_DATABASE_URI'] = 'postgresql://postgres:postgres@db:5432/skyroute_db'
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False

db.init_app(app)

@app.route('/')
def hello():
    return "Backend Flask funziona! Connessione al DB: " + str(db.engine.pool.status())

if __name__ == '__main__':
    with app.app_context():
        init_db(app)
        print("Database inizializzata")
        populate_db(app)
        print("Database popolata")
    app.run(host='0.0.0.0')
