# Basi di Dati Mod. 2 - Progetto Α.Α. 2024/2025

**Luca Cosmo**

**April 2, 2025**

## 1 Introduzione

L'obiettivo del progetto è lo sviluppo di una web application che si interfaccia con un database relazionale[cite: 1]. Il progetto deve essere sviluppato in Python, utilizzando le librerie Flask e SQLAlchemy[cite: 2]. La scelta del DBMS da utilizzare è invece libera e lasciata ai singoli gruppi (di due o tre persone), anche se è consigliato l'utilizzo di Postgres[cite: 3]. Siete invitati a leggere interamente questo documento con attenzione ed a chiarire col docente eventuali punti oscuri prima dello sviluppo del progetto[cite: 4].

## 2 Traccia: piattaforma per la gestione di viaggi aerei

Si vuole realizzare un'applicazione web per permettere la ricerca di voli delle principali compagnie e l'acquisto dei relativi biglietti[cite: 5]. Il sistema deve gestire due tipologie di utenti: le compagnie aeree e i passeggeri[cite: 6].

* **Compagnie aeree:** Possono inserire delle tratte servite dai propri aerei[cite: 7]. Ciascuna tratta collega uno specifico aeroporto (città) di partenza ed uno di destinazione da uno o più aerei in determinati periodi[cite: 8]. Ciascun volo ha associato dei costi a seconda della tipologia di biglietto (economy, business, first class)[cite: 9]. Inoltre, le compagnie possono visualizzare statistiche sul numero di passeggeri dei loro voli, il guadagno totale e le tratte maggiormente richieste[cite: 10].

* **Passeggeri:** Possono cercare i voli per viaggiare da una sorgente ad una destinazione[cite: 11]. Il viaggio può comprendere una sosta intermedia purché offra un lasso di tempo sufficiente per effettuare il cambio (almeno 2 ore)[cite: 12]. L'applicazione deve permettere l'ordinamento delle alternative possibili in base a vari parametri (costo, tempo, numero di soste, etc.)[cite: 13]. Una volta selezionata l'alternativa, i passeggeri possono procedere all'acquisto dei biglietti selezionando il posto a sedere per ciascun volo ed eventuali extras (bagaglio aggiuntivo, posti più larghi, etc.)[cite: 14].

Infine, il sistema deve fornire agli utenti l'informazione in tempo reale sulla disponibilità di posti di ciascun volo[cite: 14]. Il numero di posti disponibili deve cioè aggiornarsi automaticamente appena un utente completa l'acquisto di un biglietto[cite: 15]. La ricerca di voli può essere effettuata da qualsiasi utente, anche anonimo. Tutte le altre operazioni richiedono invece autenticazione[cite: 16].

La descrizione del progetto è deliberatamente presentata ad alto livello e si presta allo sviluppo di progetti più o meno complicati, a seconda dei gusti, della fantasia e dell'abilità dei componenti del gruppo[cite: 17]. Considerate la traccia come un semplice spunto da cui partire: potete utilizzare la vostra creatività e la vostra esperienza con applicazioni simili per identificare nuove funzionalità interessanti da implementare[cite: 18].

## 3 Requisiti del Progetto

Il progetto richiede come minimo lo svolgimento dei seguenti punti[cite: 19]:

1.  Progettazione concettuale e logica dello schema della base di dati su cui si appoggerà all'applicazione, opportunamente commentata e documentata secondo la notazione introdotta nel Modulo 1 del corso[cite: 20].
2.  Creazione di un database, anche artificiale, tramite l'utilizzo di uno specifico DBMS[cite: 21]. La creazione delle tabelle e l'inserimento dei dati può essere effettuato anche con uno script esterno al progetto[cite: 22].
3.  Implementazione di un front-end minimale basato su HTML e CSS[cite: 23]. Potete riutilizzare il front-end sviluppato per il progetto del corso "Tecnologie e applicazioni web"[cite: 24]. E' possibile utilizzare framework CSS esistenti come W3.CSS, Bootstrap o altri[cite: 25]. E' inoltre possibile fare uso di JavaScript per migliorare l'esperienza utente, ma non è richiesto e non influirà sulla valutazione finale[cite: 26].
4.  Implementazione di un back-end basato su Flask e SQLAlchemy (o Flask-SQLAlchemy)[cite: 27].

Per migliorare il progetto e la relativa valutazione è raccomandato gestire anche i seguenti aspetti[cite: 28]:

* **Integrità dei dati:** definizione di vincoli, trigger, transazioni per garantire l'integrità dei dati gestiti dall'applicazione[cite: 29].
* **Sicurezza:** definizione di opportuni ruoli e politiche di autorizzazione, oltre che di ulteriori meccanismi atti a migliorare il livello di sicurezza dell'applicazione (es. difese contro XSS e SQL injection)[cite: 30].
* **Performance:** definizione di indici o viste materializzate sulla base delle query più frequenti previste[cite: 31].
* **Astrazione dal DBMS sottostante:** uso di Expression Language o ORM per astrarre dal dialetto SQL[cite: 32].

E' possibile focalizzarsi solo su un sottoinsieme di questi aspetti, ma i progetti eccellenti cercheranno di coprirli tutti ad un qualche livello di dettaglio[cite: 32]. E' meglio approfondire adeguatamente solo alcuni di questi aspetti piuttosto che coprirli tutti in modo insoddisfacente[cite: 33].

## 4 Documentazione

Il progetto deve essere corredato da una relazione in formato PDF opportunamente strutturata, che discuta nel dettaglio le principali scelte progettuali ed implementative[cite: 34]. La documentazione deve anche chiarire (in appendice) il contributo al progetto di ciascun componente del gruppo[cite: 35]. Viene raccomandata la seguente struttura per la relazione[cite: 36]:

1.  **Introduzione:** descrizione ad alto livello dell'applicazione e struttura del documento[cite: 37].
2.  **Funzionalità principali:** una descrizione delle principali funzionalità fornite dall'applicazione, che aiuti a comprendere come avete declinato lo spunto di partenza relativo al tema scelto per il progetto[cite: 38].
3.  **Progettazione concettuale e logica della basi di dati:** opportunamente spiegate e motivate[cite: 39]. La presentazione deve seguire la notazione grafica introdotta nel Modulo 1 del corso[cite: 39].
4.  **Query principali:** una descrizione di una selezione delle query più interessanti che sono state implementate all'interno dell'applicazione, utilizzando una sintassi SQL opportuna[cite: 40].
5.  **Principali scelte progettuali:** politiche di integrità e come sono state garantite in pratica (es. trigger), definizione di ruoli e politiche di autorizzazione, uso di indici, ecc.[cite: 41]. Tutte le principali scelte progettuali devono essere opportunamente commentate e motivate[cite: 42].
6.  **Ulteriori informazioni:** scelte tecnologiche specifiche (es. librerie usate) e qualsiasi altra informazione sia necessaria per apprezzare il progetto[cite: 43].
7.  **Contributo al progetto (appendice):** una spiegazione di come i diversi membri del gruppo hanno contribuito al design ed allo sviluppo[cite: 44].

Il codice del progetto deve essere inoltre opportunamente strutturato e commentato per favorirne la manutenzione e la leggibilità[cite: 45].

## 5 Consegna e Valutazione

Ciascun gruppo deve consegnare il progetto all'interno di un unico file ZIP caricato tramite Moodle nelle finestre dedicate, tipicamente in prossimità delle sessioni di esame[cite: 46]. Il file ZIP deve contenere[cite: 47]:

* Il codice sorgente del progetto e le relative risorse (immagini, fogli di stile...)[cite: 47]. Non è richiesto un dump del database usato in fase di sviluppo e testing[cite: 48].
* La documentazione, in un unico file in formato PDF[cite: 49]. Assicuratevi che la documentazione rispetti le indicazioni della sezione precedente[cite: 49].
* Un video della durata massima di 10 minuti in cui viene fatta una demo dell'applicazione[cite: 50]. Il video deve mostrare uno screen capture che faccia vedere l'applicazione funzionante, fornendo una panoramica delle principali funzionalità implementate[cite: 51]. Il video deve essere opportunatamente commentato tramite una voce fuori campo[cite: 52].

Il progetto verrà valutato rispetto ai seguenti quattro parametri[cite: 53]:

1.  **Documentazione:** qualità, correttezza e completezza della documentazione allegata[cite: 54].
2.  **Database:** qualità della progettazione ed uso appropriato degli strumenti presentati nel corso[cite: 55].
3.  **Funzionalità:** quantità e qualità delle funzionalità implementate dall'applicazione[cite: 55].
4.  **Codice:** qualità complessiva del codice prodotto (robustezza, leggibilità, generalità, riuso...)[cite: 56].

Si noti che eventuali progetti artificiosamente complicati potrebbero essere penalizzati: implementare funzionalità complesse, ma non appropriatamente pensate o motivate, non è una buona strategia per migliorare la valutazione del proprio progetto[cite: 56].

## Esecuzione con Docker (profili)

Questo repository supporta due modalità con Docker Compose tramite profili:

- basiDiDati: frontend (Angular), backend Flask, database Postgres
- TAW: frontend (Angular), backend Node/Express, database Postgres

Comandi principali:

- Avvio basiDiDati (Flask): `docker-compose --profile basiDiDati up --build`
- Avvio TAW (Node): `docker-compose --profile TAW up --build`

Il frontend è servito su `http://localhost:4200` e il backend (Flask o Node) su `http://localhost:5001`. Il database Postgres è esposto su `localhost:5433`.
