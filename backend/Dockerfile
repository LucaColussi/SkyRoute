FROM python:3.9-slim
WORKDIR /app

# Installa dipendenze di sistema (necessarie per psycopg2)
RUN apt-get update && apt-get install -y --no-install-recommends gcc python3-dev && \
    rm -rf /var/lib/apt/lists/*

# Installa dipendenze Python
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copia il codice
COPY . .

# Variabili d'ambiente (opzionali)
# ENV FLASK_APP=app.py
# ENV FLASK_ENV=development

EXPOSE 5000
CMD ["flask", "run", "--host=0.0.0.0"]
