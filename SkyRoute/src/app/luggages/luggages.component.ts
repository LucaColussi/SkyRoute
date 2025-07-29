import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { FormsModule } from '@angular/forms';
import { PriceService } from '../services/price.service';

interface Passenger {
  type: string; // Tipo di passeggero (Adulto, Bambino, Neonato)
  ticketClass: string; // Classe del biglietto (Economy, Business, First Class)
  index: number;
  salutation: string;
  firstName: string;
  lastName: string;
  assignedSeatId?: number;
  selectedExtras: {
    [key: string]: boolean;
  };
}

interface Extra {
  id: number;
  name: string;
  description: string;
  type: string;
  price: number;
  airportType?: 'departure' | 'arrival'; // Tipo di aeroporto (partenza o arrivo)
}

@Component({
  selector: 'app-luggages',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    FormsModule
  ],
  templateUrl: './luggages.component.html',
  styleUrls: ['./luggages.component.css'],
})
export class LuggagesComponent implements OnInit {
  // Passeggeri recuperati dal localStorage
  passengers: Passenger[] = [];
  // Passeggero attualmente selezionato
  selectedPassengerId: number = 1;
  
  // Extra della compagnia aerea
  airlineExtras: Extra[] = [];
  // Extra dell'aeroporto
  airportExtras: Extra[] = [];
  
  // Informazioni volo
  flightData = {
    airlineName: 'Ryanair Airlines',
    departureCity: 'Roma',
    arrivalCity: 'Parigi',
    departureTime: '5 Maggio 2025',
    arrivalTime: '10 Maggio 2025',
    flightCode: '',
    flightId: 0,
    departureAirportId: 1, // ID predefinito, dovrebbe essere recuperato dalle API
    arrivalAirportId: 2     // ID predefinito, dovrebbe essere recuperato dalle API
  };
  
  loading = true;
  error: string | null = null;
  
  // Prezzo totale
  totalPrice: number = 0;

  constructor(
    private http: HttpClient,
    private router: Router,
    private priceService: PriceService
  ) {}

  ngOnInit(): void {
    this.loadPassengersFromLocalStorage();
    
    // Recupera i dati del volo
    this.loadFlightData();
    
    // Inizializza il prezzo base in base alla classe selezionata
    this.initializeBasePricing();
    
    // Gestisci il prezzo dei posti in base al tipo di selezione
    this.handleSeatPricing();
    
    // Recupera gli extra della compagnia aerea e dell'aeroporto
    this.loadAirlineExtras();
    this.loadAirportExtras();
  }
  
  // Nuova funzione per inizializzare il prezzo base
  initializeBasePricing(): void {
    if (this.passengers.length > 0) {
      // Usa la classe del primo passeggero (dovrebbero essere tutti uguali per assegnazione casuale)
      const firstPassengerClass = this.passengers[0].ticketClass?.toLowerCase() || 'economy';
      
      // Carica i dettagli del volo per ottenere i prezzi
      const flightId = localStorage.getItem('selectedFlightId');
      if (flightId) {
        this.http.get<any>(`${environment.apiUrl}/public/flights/id/${parseInt(flightId)}`).subscribe({
          next: (flight) => {
            let basePrice = 0;
            switch (firstPassengerClass) {
              case 'economy':
                basePrice = flight.economyPrice || 99.99;
                break;
              case 'business':
                basePrice = flight.businessPrice || 199.99;
                break;
              case 'first':
              case 'first class':
                basePrice = flight.firstClassPrice || 399.99;
                break;
              default:
                basePrice = flight.economyPrice || 99.99;
            }
            
            console.log('💰 LUGGAGES DEBUG - initializeBasePricing():');
            console.log('💰 LUGGAGES DEBUG - Classe selezionata:', firstPassengerClass);
            console.log('💰 LUGGAGES DEBUG - Prezzo base per classe:', basePrice);
            console.log('💰 LUGGAGES DEBUG - Numero passeggeri:', this.passengers.length);
            
            // Inizializza il PriceService con il prezzo corretto
            this.priceService.initializePriceBreakdown(
              basePrice,
              firstPassengerClass as 'economy' | 'business' | 'first',
              this.passengers.length
            );
            
            this.calculateTotalPrice();
          },
          error: (err) => {
            console.error('Errore nel caricamento del volo per i prezzi:', err);
            // Fallback con prezzi di default
            this.priceService.initializePriceBreakdown(99.99, 'economy', this.passengers.length);
            this.calculateTotalPrice();
          }
        });
      }
    }
  }
  
  // Nuova funzione per gestire il prezzo dei posti
  handleSeatPricing(): void {
    const isSeatsManuallySelected = localStorage.getItem('isSeatsManuallySelected') === 'true';
    const seatSelectionPrice = parseFloat(localStorage.getItem('seatSelectionPrice') || '0');
    
    console.log('💰 LUGGAGES DEBUG - handleSeatPricing():');
    console.log('💰 LUGGAGES DEBUG - isSeatsManuallySelected:', isSeatsManuallySelected);
    console.log('💰 LUGGAGES DEBUG - seatSelectionPrice:', seatSelectionPrice);
    
    if (isSeatsManuallySelected && seatSelectionPrice > 0) {
      // Selezione manuale con costo
      console.log('💰 LUGGAGES DEBUG - Applicando costo selezione manuale:', seatSelectionPrice * this.passengers.length);
      this.priceService.updateSeatsPrice(seatSelectionPrice * this.passengers.length);
    } else {
      // Selezione automatica o gratuita
      console.log('💰 LUGGAGES DEBUG - Azzerando costo posti (selezione automatica)');
      this.priceService.updateSeatsPrice(0);
    }
  }
  
  loadPassengersFromLocalStorage(): void {
    const passengersString = localStorage.getItem('passengers');
    if (passengersString) {
      try {
        const passengersData = JSON.parse(passengersString);
        
        // Aggiungiamo il campo ticketClass (sarà stato impostato dalla selezione posti) e selectedExtras a ciascun passeggero
        this.passengers = passengersData.map((p: any) => ({
          ...p,
          ticketClass: p.ticketClass || 'Economy', // Default se manca (per passeggeri senza posto selezionato)
          selectedExtras: p.selectedExtras || {}
        }));
        
        if (this.passengers.length > 0) {
          this.selectedPassengerId = this.passengers[0].index;
        }
      } catch (error) {
        console.error('Errore nel parsing dei passeggeri:', error);
        this.error = 'Errore nel recupero dei dati dei passeggeri';
      }
    } else {
      this.error = 'Nessun passeggero trovato. Tornare alla pagina precedente.';
    }
  }
  
  loadFlightData(): void {
    const flightId = localStorage.getItem('selectedFlightId');
    const flightCode = localStorage.getItem('selectedFlightCode');
    
    if (flightId) {
      this.flightData.flightId = parseInt(flightId, 10);
    }
    
    if (flightCode) {
      this.flightData.flightCode = flightCode;
      
      // In un caso reale, qui si dovrebbero caricare i dettagli completi del volo
      // tramite una chiamata API usando il flightId o flightCode
    }
  }
  
  loadAirlineExtras(): void {
    // Simuliamo il caricamento degli extra della compagnia aerea
    // In un caso reale, qui si dovrebbe fare una chiamata API
    // usando l'ID della compagnia aerea o il codice del volo
    
    this.http.get<{associatedExtras: Extra[]}>(`${environment.apiUrl}/airline/extras`).subscribe({
      next: (response) => {
        this.airlineExtras = response.associatedExtras;
        console.log('Extra della compagnia aerea:', this.airlineExtras);
      },
      error: (err) => {
        console.error('Errore nel caricamento degli extra della compagnia aerea:', err);
        
        // Dati di esempio per lo sviluppo frontend
        this.airlineExtras = [
          {
            id: 1,
            name: 'Bagaglio in cabina 10kg',
            description: 'Bagaglio a mano da 10kg, dimensioni massime 55x40x20cm',
            type: 'airline',
            price: 19.99
          },
          {
            id: 2,
            name: 'Imbarco prioritario',
            description: 'Imbarca tra i primi passeggeri',
            type: 'airline',
            price: 6.99
          },
          {
            id: 3,
            name: 'Bagaglio da stiva 20kg',
            description: 'Bagaglio da stiva fino a 20kg',
            type: 'airline',
            price: 34.99
          }
        ];
      },
      complete: () => {
        this.loading = false;
      }
    });
  }
  
  loadAirportExtras(): void {
    // Simuliamo il caricamento degli extra dell'aeroporto
    // In un caso reale, qui si dovrebbe fare una chiamata API
    // usando l'ID dell'aeroporto di partenza o arrivo
    
    // Per l'aeroporto di partenza
    this.http.get<Extra[]>(`${environment.apiUrl}/airports/${this.flightData.departureAirportId}/extras`).subscribe({
      next: (response) => {
        // Aggiungiamo un tag per identificare gli extra dell'aeroporto di partenza
        const departureExtras = response.map(extra => ({
          ...extra,
          airportType: 'departure' as const
        }));
        
        this.airportExtras = [...this.airportExtras, ...departureExtras];
        console.log('Extra dell\'aeroporto di partenza:', departureExtras);
      },
      error: (err) => {
        console.error('Errore nel caricamento degli extra dell\'aeroporto di partenza:', err);
        
        // Dati di esempio per lo sviluppo frontend
        const departureExtras = [
          {
            id: 4,
            name: 'Fast Track',
            description: 'Accesso prioritario ai controlli di sicurezza',
            type: 'airport',
            price: 9.99,
            airportType: 'departure' as const
          },
          {
            id: 5,
            name: 'Lounge',
            description: 'Accesso alla lounge dell\'aeroporto',
            type: 'airport',
            price: 29.99,
            airportType: 'departure' as const
          }
        ];
        
        this.airportExtras = [...this.airportExtras, ...departureExtras];
      }
    });
    
    // Per l'aeroporto di arrivo
    this.http.get<Extra[]>(`${environment.apiUrl}/airports/${this.flightData.arrivalAirportId}/extras`).subscribe({
      next: (response) => {
        // Aggiungiamo un tag per identificare gli extra dell'aeroporto di arrivo
        const arrivalExtras = response.map(extra => ({
          ...extra,
          airportType: 'arrival' as const
        }));
        
        this.airportExtras = [...this.airportExtras, ...arrivalExtras];
        console.log('Extra dell\'aeroporto di arrivo:', arrivalExtras);
      },
      error: (err) => {
        console.error('Errore nel caricamento degli extra dell\'aeroporto di arrivo:', err);
        
        // Dati di esempio per lo sviluppo frontend
        const arrivalExtras = [
          {
            id: 6,
            name: 'Trasferimento aeroporto-città',
            description: 'Servizio di navetta dall\'aeroporto al centro città',
            type: 'airport',
            price: 15.99,
            airportType: 'arrival' as const
          }
        ];
        
        this.airportExtras = [...this.airportExtras, ...arrivalExtras];
      },
      complete: () => {
        this.loading = false;
      }
    });
  }

  // Seleziona un passeggero
  selectPassenger(passengerId: number): void {
    this.selectedPassengerId = passengerId;
  }
  
  // Ottieni il passeggero correntemente selezionato
  get currentPassenger(): Passenger | undefined {
    return this.passengers.find(p => p.index === this.selectedPassengerId);
  }
  
  // Controlla se un extra è selezionato per il passeggero corrente
  isExtraSelected(extraId: number): boolean {
    const passenger = this.currentPassenger;
    if (!passenger) return false;
    
    return !!passenger.selectedExtras[extraId];
  }
  
  // Seleziona/deseleziona un extra per il passeggero corrente
  toggleExtra(extraId: number): void {
    const passenger = this.currentPassenger;
    if (!passenger) return;
    
    // Se non esiste l'oggetto selectedExtras, crealo
    if (!passenger.selectedExtras) {
      passenger.selectedExtras = {};
    }
    
    // Toggle della selezione
    passenger.selectedExtras[extraId] = !passenger.selectedExtras[extraId];
    
    // Aggiorniamo il localStorage
    this.savePassengersToLocalStorage();
    
    // Ricalcoliamo il prezzo totale
    this.calculateTotalPrice();
  }
  
  // Calcola il prezzo totale
  calculateTotalPrice(): void {
    let extrasTotal = 0;
    
    // Calcola il prezzo degli extra selezionati per ogni passeggero
    for (const passenger of this.passengers) {
      if (passenger.selectedExtras) {
        for (const extraId in passenger.selectedExtras) {
          if (passenger.selectedExtras[extraId]) {
            // Cerchiamo l'extra corrispondente
            const airlineExtra = this.airlineExtras.find(e => e.id === parseInt(extraId));
            const airportExtra = this.airportExtras.find(e => e.id === parseInt(extraId));
            
            if (airlineExtra) {
              extrasTotal += airlineExtra.price;
            } else if (airportExtra) {
              extrasTotal += airportExtra.price;
            }
          }
        }
      }
    }
    
    // Aggiorna il prezzo degli extra nel servizio
    this.priceService.updateExtrasPrice(extrasTotal);
    
    // Ottieni il prezzo totale dal servizio (include biglietti, posti e extra)
    this.totalPrice = this.priceService.getTotalPriceUpToNow();
  }
  
  // Salva i passeggeri nel localStorage
  savePassengersToLocalStorage(): void {
    localStorage.setItem('passengers', JSON.stringify(this.passengers));
  }
  
  // Continua al prossimo passo
  continue(): void {
    // Salva i passeggeri con gli extra selezionati
    this.savePassengersToLocalStorage();
    
    // Salva gli extra nel localStorage per la pagina di pagamento
    localStorage.setItem('airlineExtras', JSON.stringify(this.airlineExtras));
    localStorage.setItem('airportExtras', JSON.stringify(this.airportExtras));
    localStorage.setItem('baseTicketPrice', this.totalPrice.toString());
    
    // Naviga alla prossima pagina
    this.router.navigate(['/payment']);
  }
  
  // Ottiene gli ID degli extra selezionati da un passeggero
  getSelectedExtrasIds(passenger: Passenger): number[] {
    if (!passenger.selectedExtras) return [];
    
    return Object.keys(passenger.selectedExtras)
      .filter(extraId => passenger.selectedExtras[extraId])
      .map(extraId => parseInt(extraId, 10));
  }
  
  // Ottiene il nome di un extra dato il suo ID
  getExtraName(extraId: number): string {
    const airlineExtra = this.airlineExtras.find(e => e.id === extraId);
    if (airlineExtra) return airlineExtra.name;
    
    const airportExtra = this.airportExtras.find(e => e.id === extraId);
    if (airportExtra) return airportExtra.name;
    
    return 'Extra non trovato';
  }
  
  // Ottiene il prezzo di un extra dato il suo ID
  getExtraPrice(extraId: number): number {
    const airlineExtra = this.airlineExtras.find(e => e.id === extraId);
    if (airlineExtra) return airlineExtra.price;
    
    const airportExtra = this.airportExtras.find(e => e.id === extraId);
    if (airportExtra) return airportExtra.price;
    
    return 0;
  }
  
  // Calcola il totale degli extra per un passeggero
  getPassengerExtrasTotal(passenger: Passenger): number {
    if (!passenger.selectedExtras) return 0;
    
    return this.getSelectedExtrasIds(passenger)
      .reduce((total, extraId) => total + this.getExtraPrice(extraId), 0);
  }
  
  // Calcola il totale di tutti gli extra selezionati
  getAllExtrasTotal(): number {
    return this.passengers.reduce((total, passenger) => {
      return total + this.getPassengerExtrasTotal(passenger);
    }, 0);
  }

  // Ottiene il breakdown dei prezzi dal PriceService
  getPriceBreakdown() {
    return this.priceService.getPriceBreakdown();
  }

  // Ottiene il prezzo base dei biglietti
  getBaseTicketsTotal(): string {
    const breakdown = this.getPriceBreakdown();
    if (breakdown) {
      const total = breakdown.basePrice * breakdown.passengerCount;
      return total.toFixed(2);
    }
    return '0.00';
  }

  // Ottiene il prezzo dei posti
  getSeatsPrice(): number {
    const breakdown = this.getPriceBreakdown();
    return breakdown ? breakdown.seatsPrice : 0;
  }

  // Ottiene il nome della classe per il display
  getClassDisplayName(): string {
    const breakdown = this.getPriceBreakdown();
    if (!breakdown) return 'Economy';
    
    switch (breakdown.ticketClass) {
      case 'economy': return 'Economy';
      case 'business': return 'Business';
      case 'first': return 'First Class';
      default: return 'Economy';
    }
  }
}

