import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, Router } from '@angular/router';
import { HttpClient, HttpClientModule } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { FormsModule } from '@angular/forms';

interface Passenger {
  type: string;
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
    HttpClientModule,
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
    private router: Router
  ) {}

  ngOnInit(): void {
    // Recupera i passeggeri dal localStorage
    this.loadPassengersFromLocalStorage();
    
    // Recupera i dati del volo
    this.loadFlightData();
    
    // Recupera gli extra della compagnia aerea e dell'aeroporto
    this.loadAirlineExtras();
    this.loadAirportExtras();
  }
  
  loadPassengersFromLocalStorage(): void {
    const passengersString = localStorage.getItem('passengers');
    if (passengersString) {
      try {
        const passengersData = JSON.parse(passengersString);
        
        // Aggiungiamo l'oggetto selectedExtras a ciascun passeggero
        this.passengers = passengersData.map((p: any) => ({
          ...p,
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
    let total = 0;
    
    // Aggiungiamo il prezzo base del volo
    total += 135.68; // Da sostituire con il prezzo reale dal backend
    
    // Aggiungiamo il prezzo dei posti selezionati
    const seatsPrice = parseFloat(localStorage.getItem('seatsPrice') || '0');
    total += seatsPrice;
    
    // Aggiungiamo il prezzo degli extra selezionati per ogni passeggero
    for (const passenger of this.passengers) {
      if (passenger.selectedExtras) {
        for (const extraId in passenger.selectedExtras) {
          if (passenger.selectedExtras[extraId]) {
            // Cerchiamo l'extra corrispondente
            const airlineExtra = this.airlineExtras.find(e => e.id === parseInt(extraId));
            const airportExtra = this.airportExtras.find(e => e.id === parseInt(extraId));
            
            if (airlineExtra) {
              total += airlineExtra.price;
            } else if (airportExtra) {
              total += airportExtra.price;
            }
          }
        }
      }
    }
    
    this.totalPrice = total;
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
}

