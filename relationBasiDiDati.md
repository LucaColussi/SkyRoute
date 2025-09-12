# SkyRoute — Relazione di Progetto Basi di Dati (A.A. 2024/2025)

Autori: Tommaso D’Este, Luca Colussi

---

## Introduzione
SkyRoute è una web application per la ricerca di voli, la gestione di scali e l’acquisto dei relativi biglietti con selezione del posto ed extra. Il sistema serve due tipologie di utenti: passeggeri e compagnie aeree. I passeggeri cercano e acquistano biglietti (diretti o con scalo), le compagnie aeree gestiscono flotta, rotte e voli e consultano statistiche e incassi. L’app è sviluppata con Flask + SQLAlchemy lato server e Angular lato client, e si appoggia a un database relazionale PostgreSQL.

Questa relazione accompagna il codice e racconta le scelte progettuali con uno sguardo umano: partiamo dalle funzionalità, passiamo per lo schema dati (concettuale e logico), poi illustriamo alcune query/operazioni chiave, chiudendo con integrità, sicurezza, performance, astrazione dal DBMS e una nota sui contributi.

---

## Funzionalità principali
L’esperienza utente ruota attorno a una ricerca semplice ma potente, con opzioni di filtro e ordinamento chiare. La gestione delle compagnie aeree permette di pubblicare aerei, rotte e voli in modo sicuro e coerente, mentre la fase di acquisto offre selezione posto ed extra con regole di prezzo contestuali.

- Ricerca voli e scali intelligenti: l’utente può filtrare per città di partenza/arrivo, fascia di prezzo e compagnia. Gli scali sono proposti solo quando il tempo tra i voli è sufficiente (≥ 2 ore) e vengono ordinati per prezzo o durata complessiva.
- Acquisto biglietti: per ogni passeggero si sceglie la classe (Economy/Business/First), si seleziona un posto manualmente o si delega al sistema l’assegnazione nella classe desiderata; si possono aggiungere extra disponibili nel contesto (di compagnia, di volo, di aeroporto, del posto o del ticket).
- Gestione compagnie aeree: flusso di onboarding con stato richiesta (pending → accepted/denied), dashboard per gestione aerei (con configurazione e generazione automatica dei posti), rotte e voli (con prezzi per classe) e catalogo extra. Sono disponibili statistiche operative e di ricavo.
- Amministrazione e sicurezza: utente admin con funzioni dedicate (es. eliminazione utente con pulizia dei dati correlati), autenticazione JWT con cookie HttpOnly, protezione CSRF, CORS limitato agli origin di sviluppo.

> Nota: la disponibilità posti è garantita a livello di database tramite vincoli e trigger, così da evitare condizioni di race durante acquisti concorrenti.

---

## Progettazione della Base Dati
Lo schema dati è pensato per separare chiaramente domini e responsabilità: città e aeroporti, compagnie e flotta, rotte e voli, passeggeri e biglietti, extra e relative associazioni contestuali. Di seguito uno schema ER in ASCII, utile come mappa d’orientamento.

```
City (id, name)
  |1        \                     
  |         1\                    
  v          \v                   
Airport     Route (id, departureCity -> City, arrivalCity -> City, dep != arr)
                |1                         |1
                v                          v
             Flight (id, flightCode, times..., idRoute -> Route, idAirplane -> Airplane)
                              ^
                              |1
Airline (id, ...unique...)  Airplane (registration PK, model, idAirline -> Airline)
                                 |1             
                                 v              
                        AirplaneConfiguration (1–1 con Airplane)
                                 |1             
                                 v              
                               Seat (id, rowNumber, seatLetter, seatClass, idAirplane) [UNIQUE (airplane,row,letter)]

Passenger (id, email unique, ... isAdmin)
   |1
   v
 Booking (id, bookingDate, idPassenger)
   |1
   v
 Ticket (id, ticketClass, idPassenger, idFlight, idBooking, seatSelectionPrice, isSeatManuallySelected)
   |\
   | \ 
   |  \> BookedSeat (id, idTicket -> Ticket, idSeat -> Seat) [UNIQUE (idTicket,idSeat)]
   |
   \--> TicketExtra (id, idTicket, idExtra, price)

Extra (id, name, description, type: airline|airplane|seat|airport|flight|ticket)
  |\    
  | \__ AirlineExtra (idAirline, idExtra, price) [UNIQUE (idAirline,idExtra)]
  |____ AirportExtra (idAirport, idExtra, price) [UNIQUE (idAirport,idExtra)]
  \____ FlightExtra (idFlight, idExtra, price) [UNIQUE (idFlight,idExtra)]

AirlineRoute (idAirline, idRoute) [UNIQUE (idAirline,idRoute)]
```

### Entità e relazioni (in breve, con motivazioni)
Le entità seguono la traccia del dominio: una City può avere più Airport; Route collega due City distinte; Flight specializza Route su un Airplane in istanti specifici; Airline possiede Airplane; ogni Airplane ha una sola AirplaneConfiguration attiva (scelta semplificante per generare i Seat). La parte passeggeri separa Booking (ordine) e Ticket (titolo di viaggio), con BookedSeat per mantenere la flessibilità sul posto assegnato. Gli Extra sono agnostici e vengono valorizzati nel relativo contesto attraverso tabelle di associazione con prezzo.

### Vincoli e integrità (dal file `backend/init.sql`)
Per prevenire errori di modellazione a livello applicativo, i vincoli sono espressi in SQL:

- Unicità: `Flight.flightCode`, `Airline.email`, `Airline.iataCode`, `Airline.icaoCode`, `Seat(idAirplane,rowNumber,seatLetter)` e le coppie delle associazioni extra/rotte.
- Check: coerenza temporale dei voli (arrivo ≥ partenza), prezzi non negativi.
- Chiavi esterne: su tutte le relazioni per garantire coerenza referenziale.
- Indici mirati: City.name, Airport.idCity, Airplane.idAirline, Seat.idAirplane, Flight.idRoute/idAirplane/flightCode/economyPrice, Ticket.idPassenger/idFlight, ecc.
- Trigger: `trg_check_booked_seat` su `BookedSeat` evita doppie prenotazioni sullo stesso volo e posti non appartenenti all’aeromobile del volo.

### Modello logico (SQLAlchemy)
Ogni tabella è mappata 1:1 in un modello SQLAlchemy (vedi `backend/database.py`). I vincoli critici rimangono nel DB (coerenza forte), mentre l’applicazione intercetta gli errori e produce messaggi comprensibili. L’inizializzazione avviene da `backend/init.sql` (schema, indici, trigger, dati seed); le password seed usano `pgcrypto` (bcrypt), mentre a runtime l’hashing avviene con `bcrypt` Python.

---

## Query e operazioni principali
Di seguito mostriamo alcune operazioni chiave. Il backend usa ORM, ma riportiamo anche l’equivalente SQL concettuale per chiarezza.

### 1) Ricerca voli pubblica con filtri
- Endpoint: `GET /public/flights`
- Filtri supportati: `departureCity`, `arrivalCity`, `minPrice`, `maxPrice`, `airlineCode`.

SQL concettuale (semplificato):

```sql
SELECT f.*, dep.name AS departureCity, arr.name AS arrivalCity
FROM "Flight" f
JOIN "Route" r ON f."idRoute" = r."id"
JOIN "City" dep ON r."departureCity" = dep."id"
JOIN "City" arr ON r."arrivalCity" = arr."id"
WHERE (dep."name" ILIKE '%' || :departureCity || '%' OR :departureCity IS NULL)
  AND (arr."name" ILIKE '%' || :arrivalCity || '%' OR :arrivalCity IS NULL)
  AND (:minPrice IS NULL OR f."economyPrice" >= :minPrice)
  AND (:maxPrice IS NULL OR f."economyPrice" <= :maxPrice);
```

### 2) Dettaglio posti di un aereo per un volo
- Endpoint: `GET /public/airplane/{registration}/seats?flightId=...`
- Obiettivo: mostrare tutti i posti con prezzo coerente per classe e marcare quelli già prenotati sul volo.

Posti prenotati (concettuale):

```sql
SELECT bs."idSeat"
FROM "BookedSeat" bs
JOIN "Ticket" t ON t."id" = bs."idTicket"
WHERE t."idFlight" = :flightId;
```

### 3) Acquisto biglietti (diretto)
- Endpoint: `POST /tickets/purchase` (JWT richiesto)
- Flusso: creazione `Ticket`, assegnazione posto (manuale o automatica per classe), salvataggio `BookedSeat` ed eventuali `TicketExtra`. In caso di concorrenza, interviene il trigger.
- Prezzo selezione posto manuale: deriva da un extra a livello compagnia (`AirlineExtra` per l'"Extra: Selezione posto manuale").

### 4) Acquisto biglietti con scalo
- Endpoint: `POST /tickets/purchase-stopover` (JWT)
- Flusso: come sopra, replicato su due voli con coerenza di classe/assegnazione e gestione `TicketExtra` per segmento.

### 5) Statistiche compagnia aerea
- Endpoint: `GET /airline/statistics/flights`, `GET /airline/statistics/revenue` (JWT, airline approvata)
- Esempio: biglietti per volo (concettuale)

```sql
SELECT f."flightCode", COUNT(t."id") AS tickets
FROM "Flight" f
LEFT JOIN "Ticket" t ON t."idFlight" = f."id"
WHERE f."idAirplane" IN (:airplanesOfAirline)
GROUP BY f."flightCode";
```

### 6) Gestione extra e prezzi contestuali
La risoluzione del prezzo al checkout segue una priorità chiara e semplificata: `FlightExtra` → `AirlineExtra` → (per tipo airport) `AirportExtra` → `TicketExtra` (se già presente). Questo consente di applicare politiche di pricing puntuali per volo/compagnia/aeroporto senza ridondanze.

### 7) Amministrazione: eliminazione utente
- Endpoint: `DELETE /admin/users/{email}` (JWT admin)
- Logica: rimozione in ordine delle dipendenze (BookedSeat, TicketExtra, Ticket, Booking) e infine del Passenger, in transazione unica.

---

## Scelte progettuali

### Integrità dei dati
Abbiamo esplicitato i vincoli nel DB per impedire stati inconsistenti alla radice: chiavi esterne, **UNIQUE** sulle colonne sensibili, **CHECK** sui tempi e sui prezzi, e soprattutto un **trigger** per prevenire l’overbooking. L’applicazione traduce gli errori del DB in messaggi chiari per l’utente.

### Sicurezza
Autenticazione con **JWT** tramite `flask-jwt-extended`: access token e refresh token su **cookie HttpOnly** con **protezione CSRF** attiva, scadenze differenziate e controlli di ruolo (Passenger, Airline, Admin). Le password sono gestite con **bcrypt** (seed via `pgcrypto`, runtime via libreria Python). CORS è limitato a origin di sviluppo noti.

### Performance
Sono stati creati **indici** sulle colonne più usate in join/filtri. Lato API, la ricerca voli filtra lato server. Evoluzioni future possibili: paginazione dei risultati, ulteriori indici su campi data/ora, viste materializzate per statistiche.

### Astrazione dal DBMS
L’app usa **SQLAlchemy** per l’accesso ai dati, mantenendo però DDL e seed in `init.sql` per trasparenza e controllo. L’uso di feature specifiche di Postgres è limitato al necessario (pgcrypto per seed), così da favorire la portabilità.

---

## Ulteriori informazioni tecniche

### Backend
- Framework: Flask, Flask‑SQLAlchemy, Flask‑JWT‑Extended, Flask‑CORS, bcrypt.
- Architettura: blueprint `routes` con moduli tematici (airline, airplane, airports, city, flight, route, extra, ticket, admin).
- Endpoint pubblici (lettura/ricerca) e protetti (gestione compagnia, acquisti, admin) con controlli **JWT**.
- Log e gestione errori pensati per il debug durante lo sviluppo.

### Frontend (Angular)
- Componenti: ricerca/filtri/ordinamenti, voli con scalo, dettaglio aereo/posti, selezione classe, gestione extra, pagamento, ticket, dashboard compagnie, login/registrazione.
- Servizi: `flight.service`, `search.service`, `price.service`, `auth.service` (+ guardie), `airline.service`, `admin.service`.
- UX: persistenza dei parametri ricerca (localStorage), fallback locali per demo offline, stile responsive.

### Esecuzione e dati
- Inizializzazione DB: `backend/init.sql` (schema, vincoli, indici, trigger, seed).
- Connessione backend:

```txt
postgresql://postgres:postgres@db:5432/skyroute_db
```

> Non è richiesto un dump del DB: il seed riproduce dati realistici per test e demo.

---

## Contributo al progetto (appendice)

Per equalizzare i lavori, Tommaso ha curato soprattutto il backend (con alcune parti di frontend), mentre Luca ha curato soprattutto il frontend (con alcune parti di backend). In dettaglio:

### Tommaso D’Este — Backend prevalente, parte di Frontend
- Schema dati (tabelle, vincoli, indici, trigger anti‑overbooking) e seed.
- Servizi Flask: autenticazione JWT; registrazione/login (Passenger/Airline); gestione rotte/voli/aerei; gestione extra e pricing contestuale; acquisto biglietti (diretto/scalo) con assegnazione posto e transazioni.
- Statistiche e report incassi; formati di risposta delle API; logging e gestione errori.
- Sicurezza: bcrypt, cookie HttpOnly con CSRF, controlli di ruolo e ownership; CORS.
- Supporto frontend: definizione DTO/contratti API, test manuali dei flussi principali.

### Luca Colussi — Frontend prevalente, parte di Backend
- UI/UX Angular: ricerca voli, lista/ordinamento/filtri, scali (calcolo e presentazione), dettaglio volo/aereo, selezione posto, extra e checkout.
- Integrazione backend: gestione token, interceptor JWT, guardie; servizi `flight.service`, `search.service`, `price.service`, `airline.service`, `admin.service`.
- Dashboard compagnia: gestione flotta (configurazioni con generazione posti), rotte, voli ed extra; viste statistiche.
- Miglioramenti UX e fallback locali (dati di esempio) per demo; rifiniture di stile e responsive.
- Supporto backend: verifica contratti API, fix minori su endpoint/serializzazione.

Questa ripartizione ha permesso di procedere in parallelo senza blocchi, valorizzando le competenze e mantenendo una forte coerenza tra modello dati, servizi e interfaccia.
