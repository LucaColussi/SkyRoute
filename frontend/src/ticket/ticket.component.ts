// ticket.component.ts
import { Component, OnInit } from '@angular/core';
import { CommonModule, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, ActivatedRoute, Router } from '@angular/router';
import { FlightService, Flight, FlightWithStopover } from '../app/services/flight.service';

type CategoryKey = 'person';

interface Passenger {
  type: string; // Tipo di passeggero (Persona)
  ticketClass: string; // Classe del biglietto (Economy, Business, First Class)
  index: number;
  salutation: string;
  firstName: string;
  lastName: string;
}

@Component({
  selector: 'app-ticket',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './ticket.component.html',
  styleUrls: ['./ticket.component.css']
})
export class TicketComponent implements OnInit {
  counts: Record<CategoryKey, number> = {
    person: 1
  };

  // Riferimento a Math per il template
  Math = Math;

  categories: Record<CategoryKey, {
    label: string;
    subtitle: string;
    singular: string;
  }> = {
    person: { label: 'Persone', subtitle: 'Numero di passeggeri', singular: 'Persona' }
  };

  categoryKeys: CategoryKey[] = ['person'];
  passengers: Passenger[] = [];

  // Dati del volo
  flightData = {
    airlineName: 'Ryanair Airlines',
    departureCity: 'Roma',
    arrivalCity: 'Parigi',
    departureTime: '5 Maggio 2025',
    arrivalTime: '10 Maggio 2025',
    flightCode: '',
    price: 135.68,
    stopoverCity: ''
  };
  
  loading = false;
  error = '';
  
  // Nuove proprietà per gestire i biglietti acquistati
  purchasedTickets: any[] = [];
  totalPrice = 0;

  constructor(
    private route: ActivatedRoute,
    private flightService: FlightService,
    private router: Router
  ) {
    console.log('🏗️ TicketComponent constructor chiamato');
    console.log('🔧 FlightService inyettato:', !!this.flightService);
    console.log('🔧 ActivatedRoute inyettato:', !!this.route);
    console.log('🔧 Router inyettato:', !!this.router);
  }

  ngOnInit() {
    // Pulisce sempre i biglietti acquistati dal localStorage quando si configura un nuovo volo
    console.log('🚀 INIZIO - Inizializzazione del componente TicketComponent');
    console.log('🔍 URL corrente:', window.location.href);
    localStorage.removeItem('purchasedTickets');
    localStorage.removeItem('totalAmount');
    // Evita effetti di dati di scalo/price precedenti che potrebbero cambiare il volo corrente
    try {
      // Chiavi principali usate per flusso con scalo e breakdown
      localStorage.removeItem('stopoverFlightData');
      localStorage.removeItem('currentFlightStep');
      localStorage.removeItem('priceBreakdown_first');
      localStorage.removeItem('priceBreakdown_second');
    } catch {}
    
    // Avvia sempre la configurazione di un nuovo volo
    console.log('👥 Generazione passeggeri...');
    this.regeneratePassengers();
    console.log('✈️ Caricamento dati del volo...');
    this.loadFlightData();
    console.log('✅ FINE - ngOnInit completato');
  }
  
  private loadFlightData() {
    console.log('🔄 INIZIO loadFlightData()');
    this.loading = true;
    this.error = '';
    
    this.route.queryParams.subscribe(params => {
      console.log('📋 Query params ricevuti:', params);
      
      // Volo diretto
      if (params['flightId']) {
        console.log('✈️ Rilevato volo diretto con ID:', params['flightId']);
        const flightId = Number(params['flightId']);
        console.log('🔢 FlightId convertito:', flightId);
        
        console.log('🌐 Chiamata al FlightService.getFlightDetails...');
        this.flightService.getFlightDetails(flightId).subscribe({
          next: (flight) => {
            console.log('✅ Risposta ricevuta dal backend:', flight);
            if (flight) {
              console.log('📝 Aggiornamento dati del volo...');
              this.updateFlightDataFromFlight(flight);
            } else {
              console.log('❌ Nessun dato del volo ricevuto');
              this.error = 'Dati del volo non trovati';
            }
            this.loading = false;
            console.log('🏁 Loading completato per volo diretto');
          },
          error: (err) => {
            console.error('💥 ERRORE nel caricamento del volo:', err);
            console.error('💥 Dettagli errore:', JSON.stringify(err, null, 2));
            this.error = 'Errore nel caricamento del volo';
            this.loading = false;
          }
        });
      } 
      // Volo con scalo
      else if (params['firstFlightId'] && params['secondFlightId']) {
        console.log('✈️✈️ Rilevato volo con scalo:', params['firstFlightId'], 'e', params['secondFlightId']);
        const firstFlightId = Number(params['firstFlightId']);
        const secondFlightId = Number(params['secondFlightId']);
        console.log('🔢 FlightIds convertiti:', firstFlightId, secondFlightId);
        
        console.log('🌐 Chiamata al FlightService.getStopoverFlightDetails...');
        this.flightService.getStopoverFlightDetails(
          firstFlightId, 
          secondFlightId
        ).subscribe({
          next: (stopover) => {
            console.log('✅ Risposta ricevuta dal backend (scalo):', stopover);
            if (stopover) {
              console.log('📝 Aggiornamento dati del volo con scalo...');
              this.updateFlightDataFromStopover(stopover);
            } else {
              console.log('❌ Nessun dato del volo con scalo ricevuto');
              this.error = 'Dati del volo con scalo non trovati';
            }
            this.loading = false;
            console.log('🏁 Loading completato per volo con scalo');
          },
          error: (err) => {
            console.error('💥 ERRORE nel caricamento del volo con scalo:', err);
            console.error('💥 Dettagli errore:', JSON.stringify(err, null, 2));
            this.error = 'Errore nel caricamento del volo con scalo';
            this.loading = false;
          }
        });
      } else {
        // Nessun parametro valido
        console.log('⚠️ Nessun parametro di volo valido trovato');
        console.log('📋 Parametri disponibili:', Object.keys(params));
        this.loading = false;
      }
    });
    console.log('🔄 FINE loadFlightData() - subscribe attivato');
  }
  
  private updateFlightDataFromFlight(flight: Flight) {
    console.log('📝 INIZIO updateFlightDataFromFlight');
    console.log('🛩️ Dati del volo ricevuti:', flight);
    
    // Preserviamo la precisione del prezzo esattamente come arriva dal backend
    // per evitare problemi di arrotondamento con numeri a virgola mobile
    const exactPrice = flight.economyPrice !== undefined && flight.economyPrice !== null 
      ? Number(flight.economyPrice.toFixed(2))
      : 0;
      
    console.log('💰 Prezzo originale dal backend:', flight.economyPrice);
    console.log('💰 Prezzo convertito con precisione:', exactPrice);
      
    this.flightData = {
      airlineName: flight.airline?.name || 'Compagnia Sconosciuta',
      departureCity: (flight as any).departureAirportName ? `${flight.departureCity} (${(flight as any).departureAirportName})` : flight.departureCity,
      arrivalCity: (flight as any).arrivalAirportName ? `${flight.arrivalCity} (${(flight as any).arrivalAirportName})` : flight.arrivalCity,
      departureTime: new Date(flight.departureRealTime).toLocaleString('it-IT', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit'
      }),
      arrivalTime: new Date(flight.arrivalRealTime).toLocaleString('it-IT', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit'
      }),
      flightCode: flight.flightCode,
      price: exactPrice,
      stopoverCity: ''
    };
    
    console.log('📋 FlightData aggiornato:', this.flightData);
    console.log('✅ FINE updateFlightDataFromFlight');
  }
  
  private updateFlightDataFromStopover(stopover: FlightWithStopover) {
    // Preserviamo la precisione del prezzo totale
    const exactPrice = stopover.totalPrice !== undefined && stopover.totalPrice !== null 
      ? Number(stopover.totalPrice.toFixed(2))
      : 0;
      
    console.log('Prezzo originale totale del volo con scalo:', stopover.totalPrice);
    console.log('Prezzo convertito con precisione:', exactPrice);
    
    this.flightData = {
      airlineName: `${stopover.firstFlight.airline?.name || 'Compagnia Sconosciuta'} / ${stopover.secondFlight.airline?.name || 'Compagnia Sconosciuta'}`,
      departureCity: stopover.firstFlight.departureCity,
      arrivalCity: stopover.secondFlight.arrivalCity,
      departureTime: new Date(stopover.firstFlight.departureRealTime).toLocaleString('it-IT', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit'
      }),
      arrivalTime: new Date(stopover.secondFlight.arrivalRealTime).toLocaleString('it-IT', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit'
      }),
      flightCode: `${stopover.firstFlight.flightCode}/${stopover.secondFlight.flightCode}`,
      price: exactPrice,
      stopoverCity: stopover.stopoverCity
    };
  }

  increment(cat: CategoryKey) {
    this.counts[cat]++;
    this.regeneratePassengers();
  }

  decrement(cat: CategoryKey) {
    const minAllowed = cat === 'person' ? 1 : 0;
    if (this.counts[cat] > minAllowed) {
      this.counts[cat]--;
      this.regeneratePassengers();
    }
  }

  selectSalutation(passenger: Passenger, title: string) {
    passenger.salutation = title;
  }

  private regeneratePassengers() {
    console.log('👥 INIZIO regeneratePassengers');
    console.log('🔢 Counts attuali:', this.counts);
    
    // Copia dell'array precedente per riutilizzare i dati già inseriti
    const old = [...this.passengers];
    console.log('📋 Passeggeri precedenti:', old);
  
    this.passengers = [];
    let globalIndex = 1;
  
    // Per ogni categoria (adulti, bambini, neonati)
    for (const cat of this.categoryKeys) {
      const typeLabel = this.categories[cat].singular;
      console.log(`👤 Processando categoria ${cat} (${typeLabel}): ${this.counts[cat]} passeggeri`);
      
      // Ripeti tanti passeggeri quante ne indica counts[cat]
      for (let i = 0; i < this.counts[cat]; i++) {
        // Provo a pescare i valori dal precedente array, in base alla posizione globale
        const prev = old[globalIndex - 1];
  
        const newPassenger = {
          type: typeLabel,
          ticketClass: prev?.ticketClass || 'Economy', // Mantiene la classe precedente o default
          index: globalIndex,
          salutation: prev ? prev.salutation : '',
          firstName:  prev ? prev.firstName  : '',
          lastName:   prev ? prev.lastName   : ''
        };
        
        this.passengers.push(newPassenger);
        console.log(`➕ Aggiunto passeggero ${globalIndex}:`, newPassenger);
  
        globalIndex++;
      }
    }
    
    console.log('👥 FINE regeneratePassengers - Totale passeggeri:', this.passengers.length);
    console.log('📋 Array passeggeri finale:', this.passengers);
  }
  

  get allFieldsValid(): boolean {
    const isValid = this.passengers.every(p =>
      p.salutation.trim() !== '' &&
      p.firstName.trim()  !== '' &&
      p.lastName.trim()   !== ''
    );
    //console.log('✅ Verifica campi validi:', isValid, 'su', this.passengers.length, 'passeggeri');
    return isValid;
  }
  
  // Getter per debug dello stato del componente
  get debugState(): any {
    const state = {
      loading: this.loading,
      error: this.error,
      passengersCount: this.passengers.length,
      flightDataExists: !!this.flightData,
      flightCode: this.flightData?.flightCode,
      price: this.flightData?.price
    };
    console.log('🐛 Stato attuale del componente:', state);
    return state;
  }
  
  // Metodo per ottenere i centesimi del prezzo formattati con maggiore precisione
  get priceCents(): string {
    // Usiamo un approccio più preciso per evitare errori di arrotondamento
    const priceString = this.flightData.price.toFixed(2);
    const cents = priceString.split('.')[1];
    return cents;
  }
  
  // Metodo per ottenere la parte intera del prezzo
  get priceWhole(): string {
    return this.flightData.price.toFixed(2).split('.')[0];
  }

  // Metodo per la navigazione alla pagina dei posti
  navigateToSeats(): void {
    // Log dei passeggeri prima del salvataggio
    console.log('🚀 Navigazione - Salvando passeggeri:');
    this.passengers.forEach((p, index) => {
      console.log(`Passeggero ${index + 1}:`, {
        type: p.type,
        ticketClass: p.ticketClass,
        firstName: p.firstName,
        lastName: p.lastName,
        salutation: p.salutation
      });
    });
    
    // Salva i dati del volo selezionato nel localStorage
    localStorage.setItem('selectedFlightCode', this.flightData.flightCode);
    
    // Salva i dati dei passeggeri
    localStorage.setItem('passengers', JSON.stringify(this.passengers));
    console.log('💾 Passeggeri salvati nel localStorage');
    
    // Inizializza il prezzo della selezione del posto
    localStorage.setItem('seatSelectionPrice', '0.00');
    localStorage.setItem('totalSeatSelectionPrice', '0.00');
    localStorage.setItem('isSeatsManuallySelected', 'false');
    
    // Controlla se si tratta di un volo con scalo o singolo
    this.route.queryParams.subscribe(params => {
      const isStopover = params['isStopover'] === 'true';
      
      if (isStopover && params['firstFlightId'] && params['secondFlightId']) {
        // Volo con scalo - naviga al stopover-booking
        console.log('✈️✈️ Navigazione a stopover-booking per volo con scalo');
        
        // Salva gli ID dei voli per il stopover-booking
        localStorage.setItem('selectedFlightId', params['firstFlightId']);
        
        this.router.navigate(['/stopover-booking'], {
          queryParams: {
            firstFlightId: params['firstFlightId'],
            secondFlightId: params['secondFlightId'],
            isStopover: 'true'
          }
        });
      } else if (params['flightId']) {
        // Volo singolo - naviga alla pagina con scelta manuale/automatica
        console.log('✈️ Navigazione a seats per volo singolo');
        localStorage.setItem('selectedFlightId', params['flightId']);
        if (this.flightData?.flightCode) {
          localStorage.setItem('selectedFlightCode', this.flightData.flightCode);
        }
        
        this.router.navigate(['/seats'], {
          queryParams: { flightId: params['flightId'] }
        });
      } else {
        console.error('❌ Parametri di volo non validi per la navigazione');
      }
    });
  }
  
  // Nuovo metodo per gestire i biglietti acquistati
  loadPurchasedTickets(): void {
    try {
      const purchasedTicketsData = localStorage.getItem('purchasedTickets');
      if (purchasedTicketsData) {
        this.purchasedTickets = JSON.parse(purchasedTicketsData);
        
        // Calcola il prezzo totale utilizzando i metodi esistenti
        this.totalPrice = this.purchasedTickets.reduce((total, ticket) => {
          const basePrice = this.getTicketBasePrice(ticket);
          const seatSelectionPrice = this.getTicketSeatSelectionPrice(ticket);
          const extrasPrice = this.getTicketExtrasPrice(ticket);
          return total + basePrice + seatSelectionPrice + extrasPrice;
        }, 0);
        
        // Recupera anche il prezzo totale direttamente dal localStorage se disponibile
        const totalAmount = localStorage.getItem('totalAmount');
        if (totalAmount) {
          this.totalPrice = parseFloat(totalAmount);
        }
        
        console.log('Biglietti caricati:', this.purchasedTickets);
        console.log('Prezzo totale:', this.totalPrice);
        
        this.loading = false;
      }
    } catch (error) {
      console.error('Errore nel caricamento dei biglietti acquistati:', error);
      this.error = 'Errore nel caricamento dei biglietti acquistati';
      this.loading = false;
    }
  }
  
  // Metodo per ottenere il prezzo base del biglietto
  getTicketBasePrice(ticket: any): number {
    // Durante il processo di acquisto, il payload includeva il prezzo totale
    // che viene diviso tra i passeggeri
    const basePrice = localStorage.getItem('baseTicketPrice');
    if (basePrice) {
      return parseFloat(basePrice);
    }
    
    // Fallback: prezzo predefinito per classe
    if (ticket.ticketClass === 'Business') {
      return 250;
    } else if (ticket.ticketClass === 'First Class') {
      return 500;
    } else {
      return 100; // Economy
    }
  }
  
  // Nuovo metodo per ottenere il prezzo della selezione del posto
  getTicketSeatSelectionPrice(ticket: any): number {
    // Se il ticket ha direttamente il campo seatSelectionPrice, usalo
    if (ticket.seatSelectionPrice !== undefined && ticket.seatSelectionPrice !== null) {
      return parseFloat(ticket.seatSelectionPrice.toString());
    }
    
    // Altrimenti prova a recuperare dal localStorage
    const seatSelectionPrice = localStorage.getItem('seatSelectionPrice');
    if (seatSelectionPrice) {
      return parseFloat(seatSelectionPrice);
    }
    
    return 0.00;
  }
  
  // Metodo per ottenere il prezzo degli extra del biglietto
  getTicketExtrasPrice(ticket: any): number {
    if (!ticket.selectedExtras || ticket.selectedExtras.length === 0) {
      return 0;
    }
    
    try {
      // Recupera gli extra dal localStorage se disponibili
      const airlineExtras = localStorage.getItem('airlineExtras');
      const airportExtras = localStorage.getItem('airportExtras');
      
      let totalExtrasPrice = 0;
      
      if (airlineExtras) {
        const airlineExtrasData = JSON.parse(airlineExtras);
        ticket.selectedExtras.forEach((extraId: number) => {
          const extra = airlineExtrasData.find((e: any) => e.id === extraId);
          if (extra) {
            totalExtrasPrice += extra.price;
          }
        });
      }
      
      if (airportExtras) {
        const airportExtrasData = JSON.parse(airportExtras);
        ticket.selectedExtras.forEach((extraId: number) => {
          const extra = airportExtrasData.find((e: any) => e.id === extraId);
          if (extra) {
            totalExtrasPrice += extra.price;
          }
        });
      }
      
      return totalExtrasPrice;
    } catch (error) {
      console.error('Errore nel calcolo del prezzo degli extra:', error);
  // Nessun fallback: se non riusciamo a calcolare, consideriamo 0 per evitare prezzi predefiniti.
  return 0;
    }
  }
  
  // Metodo per tornare alla home
  goHome(): void {
    // Pulisce i dati del localStorage
    localStorage.removeItem('purchasedTickets');
    // Naviga alla home
    this.router.navigate(['/home']);
  }
}
