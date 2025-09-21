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
  
  purchasedTickets: any[] = [];
  totalPrice = 0;

  constructor(
    private route: ActivatedRoute,
    private flightService: FlightService,
    private router: Router
  ) {
  }

  ngOnInit() {
    localStorage.removeItem('purchasedTickets');
    localStorage.removeItem('totalAmount');
    try {
      localStorage.removeItem('stopoverFlightData');
      localStorage.removeItem('currentFlightStep');
      localStorage.removeItem('priceBreakdown_first');
      localStorage.removeItem('priceBreakdown_second');
    } catch {}
    
    // Avvia sempre la configurazione di un nuovo volo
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
            console.error('💥 ERRORE nel caricamento del volo:', err);
            console.error('💥 Dettagli errore:', JSON.stringify(err, null, 2));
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
            console.error('💥 ERRORE nel caricamento del volo con scalo:', err);
            console.error('💥 Dettagli errore:', JSON.stringify(err, null, 2));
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
    
    const exactPrice = flight.economyPrice !== undefined && flight.economyPrice !== null 
      ? Number(flight.economyPrice.toFixed(2))
      : 0;
      
      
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
    
  }
  
  private updateFlightDataFromStopover(stopover: FlightWithStopover) {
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
    
    const old = [...this.passengers];
  
    this.passengers = [];
    let globalIndex = 1;
  
    for (const cat of this.categoryKeys) {
      const typeLabel = this.categories[cat].singular;
      
      for (let i = 0; i < this.counts[cat]; i++) {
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
  
        globalIndex++;
      }
    }
    
  }
  

  get allFieldsValid(): boolean {
    const isValid = this.passengers.every(p =>
      p.salutation.trim() !== '' &&
      p.firstName.trim()  !== '' &&
      p.lastName.trim()   !== ''
    );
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
    return state;
  }
  
  // Metodo per ottenere i centesimi del prezzo formattati con maggiore precisione
  get priceCents(): string {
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
    this.passengers.forEach((p, index) => {
      console.log(`Passeggero ${index + 1}:`, {
        type: p.type,
        ticketClass: p.ticketClass,
        firstName: p.firstName,
        lastName: p.lastName,
        salutation: p.salutation
      });
    });
    
    localStorage.setItem('selectedFlightCode', this.flightData.flightCode);
    
    localStorage.setItem('passengers', JSON.stringify(this.passengers));
    
    localStorage.setItem('seatSelectionPrice', '0.00');
    localStorage.setItem('totalSeatSelectionPrice', '0.00');
    localStorage.setItem('isSeatsManuallySelected', 'false');
    
    this.route.queryParams.subscribe(params => {
      const isStopover = params['isStopover'] === 'true';
      
      if (isStopover && params['firstFlightId'] && params['secondFlightId']) {
        // Volo con scalo - naviga al stopover-booking
        this.router.navigate(['/stopover-booking'], {
          queryParams: {
            firstFlightId: params['firstFlightId'],
            secondFlightId: params['secondFlightId'],
            isStopover: 'true'
          }
        });
      } else if (params['flightId']) {
        localStorage.setItem('selectedFlightId', params['flightId']);
        if (this.flightData?.flightCode) {
          localStorage.setItem('selectedFlightCode', this.flightData.flightCode);
        }
        
        this.router.navigate(['/seats'], {
          queryParams: { flightId: params['flightId'] }
        });
      } else {
        console.error('Parametri di volo non validi per la navigazione');
      }
    });
  }
  
  // Nuovo metodo per gestire i biglietti acquistati
  loadPurchasedTickets(): void {
    try {
      const purchasedTicketsData = localStorage.getItem('purchasedTickets');
      if (purchasedTicketsData) {
        this.purchasedTickets = JSON.parse(purchasedTicketsData);
        
        this.totalPrice = this.purchasedTickets.reduce((total, ticket) => {
          const basePrice = this.getTicketBasePrice(ticket);
          const seatSelectionPrice = this.getTicketSeatSelectionPrice(ticket);
          const extrasPrice = this.getTicketExtrasPrice(ticket);
          return total + basePrice + seatSelectionPrice + extrasPrice;
        }, 0);
        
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
    const basePrice = localStorage.getItem('baseTicketPrice');
    if (basePrice) {
      return parseFloat(basePrice);
    }
    
    if (ticket.ticketClass === 'Business') {
      return 250;
    } else if (ticket.ticketClass === 'First Class') {
      return 500;
    } else {
      return 100; // Economy
    }
  }
  
  getTicketSeatSelectionPrice(ticket: any): number {
    if (ticket.seatSelectionPrice !== undefined && ticket.seatSelectionPrice !== null) {
      return parseFloat(ticket.seatSelectionPrice.toString());
    }
    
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
  return 0;
    }
  }
  
  goHome(): void {
    localStorage.removeItem('purchasedTickets');
    this.router.navigate(['/home']);
  }
}
