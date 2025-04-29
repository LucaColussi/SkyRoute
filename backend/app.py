from flask import Flask
from flask_sqlalchemy import SQLAlchemy

app = Flask(__name__)
app.config['SQLALCHEMY_DATABASE_URI'] = 'postgresql://postgres:postgres@db:5432/skyroute_db'
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False

db = SQLAlchemy(app)

@app.route('/')
def hello():
    return "Backend Flask funziona! Connessione al DB: " + str(db.engine.pool.status())

if __name__ == '__main__':
    app.run(host='0.0.0.0')
