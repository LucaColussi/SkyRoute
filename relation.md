<div align="center">

# SkyRoute
## Technical System Report

</div>

## Indice
- [1. Introduzione](#1-introduzione)
- [2. Funzionalità principali](#2-funzionalità-principali)
- [3. Progettazione concettuale e logica della base di dati](#3-progettazione-concettuale-e-logica-della-base-di-dati)
- [4. Query principali](#4-query-principali)
- [5. Principali scelte progettuali](#5-principali-scelte-progettuali)
- [6. Ulteriori informazioni](#6-ulteriori-informazioni)
- [7. Contributo al progetto (appendice)](#7-contributo-al-progetto-appendice)

## 1. Introduzione
SkyRoute è un sistema gestionale per compagnie aeree e passeggeri che consente di registrare vettori, programmare voli, configurare aeromobili e acquistare biglietti con servizi aggiuntivi. Il documento riassume gli aspetti più rilevanti del backend Python/Flask: la panoramica delle funzionalità offerte, le query principali implementate, le scelte progettuali che hanno guidato lo sviluppo, le tecnologie adottate e il contributo dei membri del team. La Sezione 3 raccoglie i diagrammi concettuale e logico secondo la notazione richiesta dal corso.

## 2. Funzionalità principali
- **Registrazione compagnie aeree**: endpoint REST che permette ai vettori di richiedere l’accesso fornendo dati anagrafici e credenziali, con stato iniziale `pending` in attesa di approvazione amministrativa.
- **Gestione amministrativa**: API riservate agli admin per approvare o rifiutare le compagnie, consultare l’elenco delle richieste e monitorare lo stato delle utenze.
- **Pubblicazione voli**: strumenti per le compagnie accettate per recuperare rotte disponibili, generare codici volo coerenti con il prefisso IATA e pianificare nuove tratte associando aeromobili e tariffe di classe.
- **Ricerca voli per passeggeri**: servizio pubblico di consultazione con filtri su città di partenza/arrivo, intervalli di prezzo e compagnia, restituendo informazioni su orari, aeroporti e tariffe.
- **Gestione prenotazioni**: modello dati che collega biglietti, extra acquistabili, posti assegnati e prenotazioni aggregate, con controlli di coerenza sui posti già occupati.
- **Sistema di autenticazione**: login con password cifrate tramite bcrypt, emissione di JWT (access e refresh token) e middleware che protegge le rotte sensibili per compagnie e amministratori.

## 3. Progettazione concettuale e logica della base di dati
Di seguito i diagrammi definitivi secondo la notazione del Modulo 1. 
![Schema concettuale](SkyRouteConceptualModel.drawio.svg)

![Schema logico](SkyRouteRelational.drawio.svg)

### Modello informativo basato su `backend/database.py`
- **Città, aeroporti e rotte**: `City` (PK `id`) raccoglie gli scali; `Airport` punta alla città tramite `idCity` e costituisce la base per gli extra aeroportuali (`AirportExtra`). `Route` collega due città attraverso i campi `departureCity` e `arrivalCity` (entrambi FK verso `City`) con un vincolo che impedisce collegamenti auto-referenziali.
- **Compagnie, flotta e cabine**: `Airline` (PK `id`) è legata alla propria flotta `Airplane` mediante `idAirline`. Ogni aeromobile possiede una sola `AirplaneConfiguration` (FK `idAirplane`) che descrive disposizione delle file e posti per classe. I posti fisici sono modellati da `Seat`, riferiscono l'aeromobile tramite `idAirplane` e ne garantiscono l'unicità attraverso la combinazione (`idAirplane`, `rowNumber`, `seatLetter`).
- **Operatività dei voli**: `Flight` connette rotta (`idRoute`) e aeromobile (`idAirplane`), memorizzando orari pianificati e reali, oltre alle tre fasce tariffarie. `AirlineRoute` abilita relazioni molti-a-molti tra compagnie e rotte. Gli extra specifici di un volo vengono gestiti da `FlightExtra`, mentre `AirlineExtra` fornisce prezzi di default a livello di vettore.
- **Catalogo servizi extra**: la tabella `Extra` rappresenta il catalogo unificato (tipi: airline, airplane, seat, airport, flight, ticket). `AirportExtra` lega un servizio ad uno scalo specifico; `TicketExtra` memorizza gli optional acquistati su un biglietto.
- **Prenotazioni e passeggeri**: `Passenger` (FK univoca su `email`) può creare `Booking` aggregate. Ogni `Ticket` collega un passeggero a un volo (campi `idPassenger`, `idFlight`) e opzionalmente a una prenotazione (`idBooking`). `BookedSeat` associa un posto fisico ad un biglietto e consente di controllare la disponibilità lato database.

### Note strutturali e vincoli implementati
- **Chiavi e unicità**: il modello ORM replica i vincoli definiti nello schema SQL: `Airline.email`, `Airline.iataCode`, `Airline.icaoCode`, `Passenger.email` sono unici; sono previste chiavi composte su `Seat`, `AirlineExtra`, `AirportExtra`, `AirlineRoute`, `FlightExtra`, `TicketExtra`, `BookedSeat` per evitare duplicazioni di associazioni.
- **Vincoli di dominio**: `Flight` applica `CHECK` su prezzi non negativi e cronologia oraria coerente; le colonne booleane (`Passenger.isAdmin`, `Ticket.isSeatManuallySelected`) hanno default espliciti. `Airline.requestStatus` assume per default `pending`, riflettendo il flusso approvativo implementato nelle API.
- **Indici applicativi**: gli indici dichiarati (es. `idx_city_name`, `idx_airplane_idairline`, `idx_flight_idroute`, `idx_ticket_idpassenger`) presidiano le join usate da endpoint pubblici e dalle dashboard, riducendo il costo di ricerca senza denormalizzare il modello.
- **Integrità avanzata**: il trigger `trg_check_booked_seat`, creato all'avvio dell'applicazione, fa rispettare regole non esprimibili con soli constraint: impedisce doppie prenotazioni dello stesso posto sul medesimo volo e garantisce che il posto appartenga all'aeromobile del volo.

## 4. Query principali
- **Ricerca voli pubblici con filtri dinamici**: riproduce la logica dell’endpoint `/public/flights`, unendo le tabelle `Flight`, `Route`, `City` e filtrando per prezzo e compagnia.
```sql
SELECT f."id", f."flightCode", f."departureRealTime", f."arrivalRealTime",
       dc."name" AS "departureCity", ac."name" AS "arrivalCity",
       f."economyPrice", f."businessPrice", f."firstClassPrice"
FROM "Flight" AS f
JOIN "Route" AS r ON r."id" = f."idRoute"
JOIN "City"  AS dc ON dc."id" = r."departureCity"
JOIN "City"  AS ac ON ac."id" = r."arrivalCity"
WHERE (:departure_city IS NULL OR dc."name" ILIKE '%' || :departure_city || '%')
  AND (:arrival_city   IS NULL OR ac."name" ILIKE '%' || :arrival_city || '%')
  AND (:min_price IS NULL OR f."economyPrice" >= :min_price)
  AND (:max_price IS NULL OR f."economyPrice" <= :max_price)
  AND (:airline_code IS NULL OR f."idAirplane" IN (
        SELECT a."registration"
        FROM "Airplane" AS a
        JOIN "Airline"  AS al ON al."id" = a."idAirline"
        WHERE al."iataCode" = :airline_code
      ));
```

- **Assegnazione automatica dei posti liberi**: la logica usata in `/tickets/purchase` ricerca i posti ancora disponibili per una classe specifica, escludendo quelli già prenotati per lo stesso volo mediante un sotto-select su `BookedSeat` e `Ticket`.
```sql
SELECT s."id", s."rowNumber", s."seatLetter"
FROM "Seat" AS s
JOIN "Airplane" AS ap ON ap."registration" = s."idAirplane"
JOIN "Flight"   AS f  ON f."idAirplane" = ap."registration"
WHERE f."id" = :flight_id
  AND s."seatClass" = :seat_class
  AND s."id" NOT IN (
      SELECT bs."idSeat"
      FROM "BookedSeat" AS bs
      JOIN "Ticket" AS t ON t."id" = bs."idTicket"
      WHERE t."idFlight" = :flight_id
  );
```

- **Determinazione gerarchica del prezzo di un extra**: la funzione `get_extra_price` valuta in cascata le diverse sorgenti di prezzo (volo, compagnia, aeroporti di partenza/arrivo, ticket). Un esempio semplificato dell’ordine di ricerca è il seguente:
```sql
-- 1) Prezzo specifico del volo
SELECT fe."price"
FROM "FlightExtra" AS fe
WHERE fe."idFlight" = :flight_id
  AND fe."idExtra"  = :extra_id;

-- 2) Prezzo della compagnia
SELECT ae."price"
FROM "AirlineExtra" AS ae
JOIN "Airplane" AS ap ON ap."idAirline" = ae."idAirline"
WHERE ap."registration" = :airplane_registration
  AND ae."idExtra" = :extra_id;

-- 3) Prezzi legati agli aeroporti della rotta
SELECT axe."price"
FROM "AirportExtra" AS axe
WHERE axe."idExtra" = :extra_id
  AND axe."idAirport" IN (:departure_airport_id, :arrival_airport_id);
```
Se nessuna delle interrogazioni produce un risultato, il sistema imposta il costo dell'extra a 0,00 €, garantendo un comportamento deterministico.

- **Suggerimento del codice volo più recente**: usata da `/airline/routes/<route_id>/previous-flight-code` per recuperare l’ultimo volo della compagnia sulla rotta selezionata.
```sql
SELECT f."flightCode"
FROM "Flight" AS f
WHERE f."idRoute" = :route_id
  AND f."idAirplane" IN (
      SELECT ap."registration"
      FROM "Airplane" AS ap
      WHERE ap."idAirline" = :airline_id)
ORDER BY f."flightCode" DESC
LIMIT 1;
```

- **Statistiche sui voli della compagnia**: query base per calcolare lo stato dei voli associati a un vettore autenticato.
```sql
SELECT COUNT(*) FILTER (WHERE f."arrivalRealTime" < NOW()) AS "completed",
       COUNT(*)                                         AS "total"
FROM "Flight" AS f
WHERE f."idAirplane" IN (
      SELECT ap."registration"
      FROM "Airplane" AS ap
      WHERE ap."idAirline" = :airline_id);
```

- **Servizi extra associati ai biglietti**: estrazione degli optional acquistati per una determinata prenotazione.
```sql
SELECT te."idExtra", e."name", e."type", te."price"
FROM "TicketExtra" AS te
JOIN "Extra" AS e ON e."id" = te."idExtra"
WHERE te."idTicket" = :ticket_id;
```

## 5. Principali scelte progettuali
- **Vincoli e coerenza**: si è optato per definire a livello ORM gli stessi vincoli presenti nel modello SQL iniziale (chiavi uniche per email e codici, `CHECK` sulle tariffe, `UNIQUE` compositi per posti e servizi) così da mantenere allineate definizione logica e implementazione.
- **Trigger anti-doppia prenotazione**: il trigger `trg_check_booked_seat` previene l’inserimento o l’aggiornamento di record in `BookedSeat` se il posto è già occupato sul medesimo volo o appartiene a un aeromobile diverso, garantendo integrità referenziale oltre i vincoli standard.
- **Autenticazione e autorizzazione**: l’infrastruttura JWT di Flask-JWT-Extended protegge le API di compagnia e admin; le credenziali sono cifrate con bcrypt e vengono restituite coppie di token access/refresh.
- **Indici e performance**: indici mirati (`idx_city_name`, `idx_flight_idroute`, `idx_ticket_idpassenger`, ecc.) supportano le query più frequenti (ricerca voli, consultazione biglietti, join sugli extra). L’uso di `SQLAlchemy` consente di mantenere gli indici sia nello schema ORM sia in Postgres.
- **Estensioni Postgres**: l’estensione `pgcrypto` è abilitata automaticamente per usare `crypt()` negli script di popolamento e garantire uniformità con le password generate a runtime.

## 6. Ulteriori informazioni
- **Stack tecnologico**: Python 3.9, Flask 3, Flask-SQLAlchemy, Flask-JWT-Extended, Flask-CORS, bcrypt e PostgreSQL 13, orchestrati tramite Docker Compose.
- **Struttura del backend**: architettura modulare con blueprint Flask per ambiti funzionali (`airline`, `flight`, `ticket`, ecc.), separazione del modello dati in `database.py` e script SQL di seeding.
- **Deploy locale**: previsto tramite profilo Docker Compose `basiDiDati`, con inizializzazione automatica dello schema all’avvio dell’app Flask e caricamento dei dati base dal file `init.sql`.
- **Logging e debug**: middleware `before_request` logga richieste e header (inclusi token) per facilitare il debug durante lo sviluppo.

## 7. Contributo al progetto (appendice)
- **Tommaso D’Este (900772)**: ha guidato la progettazione dell’architettura backend in Python/Flask, curando la modellazione dei blueprint, la definizione delle rotte REST protette da JWT e l’integrazione con SQLAlchemy. Si è occupato del refactoring del file `database.py`, della gestione dei trigger e dei vincoli di integrità e ha predisposto gli script di seeding e il bootstrap automatico del database in Docker. Inoltre ha contribuito alla documentazione tecnica e al tracciamento delle decisioni progettuali.
- **Luca Colussi (901150)**: ha coordinato lo sviluppo del frontend e l’esperienza utente, implementando i flussi di autenticazione, la ricerca voli e la sezione di acquisto biglietti. Sul backend ha collaborato alla validazione dei dati, alla definizione delle query più complesse (ricerca voli, assegnazione posti, pricing degli extra) e ai test end-to-end. È stato responsabile della configurazione Docker Compose finale e dell’aggiornamento della documentazione funzionale.

Entrambi i membri hanno lavorato fianco a fianco sulla progettazione concettuale e logica della base dati, sull’allineamento tra schema ORM e script SQL e sulla verifica congiunta delle politiche di sicurezza e delle performance delle query principali.
