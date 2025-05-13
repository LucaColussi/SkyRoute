// ticket.component.ts
import { Component, OnInit } from '@angular/core';
import { CommonModule, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, ActivatedRoute } from '@angular/router';
import { FlightService, Flight, FlightWithStopover } from '../services/flight.service';

type CategoryKey = 'adult' | 'child' | 'infant';

interface Passenger {
  type: string;
  index: number;
  salutation: string;
  firstName: string;
  lastName: string;
}

@Component({
  selector: 'app-ticket',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, DecimalPipe],
  templateUrl: './ticket.component.html',
  styleUrls: ['./ticket.component.css']
})
export class TicketComponent implements OnInit {
  counts: Record<CategoryKey, number> = {
    adult: 1,
    child: 0,
    infant: 0
  };

  // Riferimento a Math per il template
  Math = Math;

  categories: Record<CategoryKey, {
    label: string;
    subtitle: string;
    singular: string;
  }> = {
    adult:  { label: 'Adulti',  subtitle: 'Maggiori di 16 anni', singular: 'Adulto'  },
    child:  { label: 'Bambini', subtitle: 'Da 2 a 15 anni',     singular: 'Bambino' },
    infant: { label: 'Neonati', subtitle: 'Minori di 2 anni',    singular: 'Neonato' }
  };

  categoryKeys: CategoryKey[] = ['adult','child','infant'];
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

  constructor(
    private route: ActivatedRoute,
    private flightService: FlightService
  ) {}

  ngOnInit() {
    this.regeneratePassengers();
    this.loadFlightData();
  }
  
  private loadFlightData() {
    this.loading = true;
    this.error = '';
    
    this.route.queryParams.subscribe(params => {
      // Volo diretto
      if (params['flightId']) {
        const flightId = Number(params['flightId']);
        this.flightService.getFlightDetails(flightId).subscribe({
          next: (flight) => {
            if (flight) {
              this.updateFlightDataFromFlight(flight);
            } else {
              this.error = 'Dati del volo non trovati';
            }
            this.loading = false;
          },
          error: (err) => {
            console.error('Errore nel caricamento del volo:', err);
            this.error = 'Errore nel caricamento del volo';
            this.loading = false;
          }
        });
      } 
      // Volo con scalo
      else if (params['firstFlightId'] && params['secondFlightId']) {
        const firstFlightId = Number(params['firstFlightId']);
        const secondFlightId = Number(params['secondFlightId']);
        this.flightService.getStopoverFlightDetails(
          firstFlightId, 
          secondFlightId
        ).subscribe({
          next: (stopover) => {
            if (stopover) {
              this.updateFlightDataFromStopover(stopover);
            } else {
              this.error = 'Dati del volo con scalo non trovati';
            }
            this.loading = false;
          },
          error: (err) => {
            console.error('Errore nel caricamento del volo con scalo:', err);
            this.error = 'Errore nel caricamento del volo con scalo';
            this.loading = false;
          }
        });
      } else {
        // Nessun parametro valido
        this.loading = false;
      }
    });
  }
  
  private updateFlightDataFromFlight(flight: Flight) {
    // Preserviamo la precisione del prezzo esattamente come arriva dal backend
    // per evitare problemi di arrotondamento con numeri a virgola mobile
    const exactPrice = flight.economyPrice !== undefined && flight.economyPrice !== null 
      ? Number(flight.economyPrice.toFixed(2))
      : 0;
      
    console.log('Prezzo originale dal backend:', flight.economyPrice);
    console.log('Prezzo convertito con precisione:', exactPrice);
      
    this.flightData = {
      airlineName: flight.airline?.name || 'Compagnia Sconosciuta',
      departureCity: flight.departureCity,
      arrivalCity: flight.arrivalCity,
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
    const minAllowed = cat === 'adult' ? 1 : 0;
    if (this.counts[cat] > minAllowed) {
      this.counts[cat]--;
      this.regeneratePassengers();
    }
  }

  selectSalutation(passenger: Passenger, title: string) {
    passenger.salutation = title;
  }

  private regeneratePassengers() {
    // Copia dell'array precedente per riutilizzare i dati già inseriti
    const old = [...this.passengers];
  
    this.passengers = [];
    let globalIndex = 1;
  
    // Per ogni categoria (adulti, bambini, neonati)
    for (const cat of this.categoryKeys) {
      const typeLabel = this.categories[cat].singular;
      // Ripeti tanti passeggeri quante ne indica counts[cat]
      for (let i = 0; i < this.counts[cat]; i++) {
        // Provo a pescare i valori dal precedente array, in base alla posizione globale
        const prev = old[globalIndex - 1];
  
        this.passengers.push({
          type: typeLabel,
          index: globalIndex,
          salutation: prev ? prev.salutation : '',
          firstName:  prev ? prev.firstName  : '',
          lastName:   prev ? prev.lastName   : ''
        });
  
        globalIndex++;
      }
    }
  }
  

  get allFieldsValid(): boolean {
    return this.passengers.every(p =>
      p.salutation.trim() !== '' &&
      p.firstName.trim()  !== '' &&
      p.lastName.trim()   !== ''
    );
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
    // Salva i dati del volo selezionato nel localStorage
    // Questi dati verranno utilizzati dalla pagina seats
    localStorage.setItem('selectedFlightCode', this.flightData.flightCode);
    
    // Salva i dati dei passeggeri
    localStorage.setItem('passengers', JSON.stringify(this.passengers));
    
    // Se il volo ha un ID, salvarlo nel localStorage
    this.route.queryParams.subscribe(params => {
      if (params['flightId']) {
        localStorage.setItem('selectedFlightId', params['flightId']);
      } else if (params['firstFlightId']) {
        // Nel caso di voli con scalo, utilizziamo l'ID del primo volo
        localStorage.setItem('selectedFlightId', params['firstFlightId']);
      }
    });
  }
}
