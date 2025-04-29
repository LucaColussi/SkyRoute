FROM node:20

WORKDIR /app

# Installa Angular CLI globalmente PRIMA di tutto
RUN npm install -g @angular/cli

# Copia solo i package.json
COPY package*.json ./

# Installa le dipendenze
RUN npm install

# Copia il resto del codice
COPY . .

EXPOSE 4200

CMD ["npm", "start"]
