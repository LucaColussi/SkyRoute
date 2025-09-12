import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { PriceService } from '../services/price.service';

interface Seat {
  id: number;
  rowNumber: number;
  seatLetter: string;
  hasMoreSpace: boolean;
  seatClass: 'economy' | 'business' | 'first';
  selected: boolean;
  booked: boolean;
  price: number;
  assignedPassenger?: Passenger; // Passeggero assegnato al posto
}

interface Passenger {
  type: string; // Tipo di passeggero (Adulto, Bambino, Neonato)
  ticketClass: string; // Classe del biglietto (Economy, Business, First Class)
  index: number;
  salutation: string;
  firstName: string;
  lastName: string;
  assignedSeatId?: number; // ID del posto assegnato al passeggero
}

interface AirplaneConfiguration {
  totalRows: number;
  seatsPerRow: number;
  firstClassRows: number;
  businessClassRows: number;
  economyClassRows: number;
}

interface Flight {
  id: number;
  flightCode: string;
  departureCity: string;
  arrivalCity: string;
  departureRealTime: string;
  arrivalRealTime: string;
  economyPrice: number;
  businessPrice: number;
  firstClassPrice: number;
  airline: {
    name: string;
    iataCode: string;
  };
}

@Component({
  selector: 'app-seats-selection',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: './seats-selection.component.html',
  styleUrls: ['./seats-selection.component.css']
})
export class SeatsSelectionComponent implements OnInit {
  seats: Seat[] = [];
  passengers: Passenger[] = []; // Lista dei passeggeri
  
  // Passeggero attualmente selezionato per l'assegnazione del posto
  selectedPassengerIndex: number = 1;
  
  airplaneConfig: AirplaneConfiguration | null = null;
  flight: Flight | null = null;
  airplaneRegistration: string = '';
  flightCode: string = '';
  flightId: number | null = null;
  
  // Numero massimo di posti selezionabili (default a 1 passeggero)
  maxSelectableSeats: number = 1;
  
  // Lettere per i posti a sedere
  seatLetters: string[] = ['A', 'B', 'C', 'D', 'E', 'F'];
  
  // Informazioni volo (verranno sostituite con dati reali)
  flightInfo = {
    airline: '',
    departure: '',
    arrival: '',
    flightCode: '',
    departureDate: '',
    departureTime: '',
    price: 0
  };
  
  totalPrice: number = 0;
  
  loading: boolean = true;
  error: string | null = null;
  // Prezzo selezione manuale posto (derivato dalla compagnia del volo)
  manualSeatPrice: number = 0;
  
  constructor(
    private router: Router,
    private route: ActivatedRoute,
    private http: HttpClient,
    private priceService: PriceService
  ) {}
  
  ngOnInit(): void {
    // Leggi prima i parametri espliciti della rotta, poi fallback al localStorage
    const qp = this.route.snapshot.queryParams;
    const qpFlightId = qp['flightId'] ? parseInt(qp['flightId'], 10) : 0;
    const qpFlightCode = qp['flightCode'] || '';

    // Se presenti, i parametri query hanno priorità e sincronizzano il localStorage
    if (qpFlightId && qpFlightId > 0) {
      this.flightId = qpFlightId;
      localStorage.setItem('selectedFlightId', String(qpFlightId));
    } else {
      this.flightId = parseInt(localStorage.getItem('selectedFlightId') || '0', 10);
    }

    if (qpFlightCode) {
      this.flightCode = qpFlightCode;
      localStorage.setItem('selectedFlightCode', qpFlightCode);
    } else {
      this.flightCode = localStorage.getItem('selectedFlightCode') || '';
    }
    
    // Carica i passeggeri dal localStorage
    const savedPassengersString = localStorage.getItem('passengers');
    if (savedPassengersString) {
      try {
        const passengersData = JSON.parse(savedPassengersString);
        // Assicuriamoci che ogni passeggero abbia il campo ticketClass
        this.passengers = passengersData.map((p: any) => ({
          ...p,
          ticketClass: p.ticketClass || 'Economy' // Default se manca
        }));
        console.log('Passeggeri caricati:', this.passengers);
      } catch (error) {
        console.error('Errore nel parsing dei passeggeri:', error);
        this.error = 'Errore nel recupero dei dati dei passeggeri';
      }
    } else {
      this.error = 'Nessun passeggero trovato. Torna alla pagina precedente.';
    }
    
    if (!this.flightCode && !this.flightId) {
      this.error = 'Nessun volo selezionato';
      this.loading = false;
      return;
    }
    
    // Carica i dettagli del volo
    this.loadFlightDetails();
  }
  
  loadFlightDetails(): void {
    // Utilizziamo l'ID del volo se disponibile, altrimenti il codice del volo
    const endpoint = this.flightId && this.flightId > 0 
      ? `${environment.apiUrl}/public/flights/id/${this.flightId}`
      : `${environment.apiUrl}/public/flights/${this.flightCode}`;
    
    this.http.get<Flight>(endpoint).subscribe({
      next: (flight) => {
        this.flight = flight;
        this.flightId = flight.id;
        this.flightCode = flight.flightCode;

        // Sync: aggiorna subito il volo selezionato nel PriceService e nel localStorage
        // per evitare inconsistenze quando si passa a /luggages
        try {
          this.priceService.saveSelectedFlight(flight);
        } catch (e) {
          // Fallback in caso di errori imprevisti
          localStorage.setItem('selectedFlightId', String(flight.id));
          localStorage.setItem('selectedFlightCode', flight.flightCode);
          localStorage.setItem('selectedFlight', JSON.stringify({
            id: flight.id,
            flightCode: flight.flightCode,
            economyPrice: flight.economyPrice,
            businessPrice: flight.businessPrice,
            firstClassPrice: flight.firstClassPrice,
            selectedClass: 'economy'
          }));
        }
        
        // Aggiorna le informazioni del volo visualizzate
        this.flightInfo = {
          airline: flight.airline?.name || 'Compagnia sconosciuta',
          departure: flight.departureCity,
          arrival: flight.arrivalCity,
          flightCode: flight.flightCode,
          departureDate: new Date(flight.departureRealTime).toLocaleDateString('it-IT'),
          departureTime: new Date(flight.departureRealTime).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }),
          price: flight.economyPrice
        };
        // Carica prezzo manual seat extra (AirlineExtra) per il volo
        this.http.get<any>(`${environment.apiUrl}/public/flights/${this.flightCode}/extras`).subscribe({
          next: (res) => {
            const manual = (res?.flightExtras || []).find((x: any) => x.name === 'Selezione posto manuale');
            this.manualSeatPrice = manual && typeof manual.price === 'number' ? manual.price : 0;
          },
          error: () => {
            this.manualSeatPrice = 0;
          }
        });
        
        // Ottieni i dettagli dell'aereo per questo volo
        this.http.get<any>(`${environment.apiUrl}/public/flights/${this.flightCode}/airplane`).subscribe({
          next: (airplane) => {
            this.airplaneRegistration = airplane.registration;
            this.airplaneConfig = airplane.configuration;
            this.flightId = airplane.flightId || this.flightId;
            
            // Ora carica i posti dell'aereo
            this.loadAirplaneSeats();
          },
          error: (err) => {
            console.error('Errore nel caricamento dei dettagli dell\'aereo:', err);
            this.error = 'Impossibile caricare i dettagli dell\'aereo';
            this.loading = false;
          }
        });
      },
      error: (err) => {
        console.error('Errore nel caricamento dei dettagli del volo:', err);
        this.error = 'Impossibile caricare i dettagli del volo';
        this.loading = false;
      }
    });
  }
  
  loadAirplaneSeats(): void {
    this.http.get<any>(`${environment.apiUrl}/public/airplane/${this.airplaneRegistration}/seats?flightId=${this.flightId}`).subscribe({
      next: (response) => {
        // Mappiamo i dati dei posti dal backend al formato usato dal componente
        this.seats = response.seats.map((seat: any) => {
          return {
            id: seat.id,
            rowNumber: seat.rowNumber,
            seatLetter: seat.seatLetter,
            hasMoreSpace: seat.hasMoreSpace,
            seatClass: seat.seatClass,
            selected: false,
            booked: seat.isBooked,
            price: seat.price
          };
        });
        
        this.loading = false;
      },
      error: (err) => {
        console.error('Errore nel caricamento dei posti:', err);
        this.error = 'Impossibile caricare i posti dell\'aereo';
        this.loading = false;
      }
    });
  }
  
  // Seleziona il passeggero corrente per l'assegnazione del posto
  selectPassenger(index: number): void {
    this.selectedPassengerIndex = index;
  }
  
  // Verifica se un passeggero ha già un posto assegnato
  hasAssignedSeat(passengerId: number): boolean {
    return this.passengers.some(p => p.index === passengerId && p.assignedSeatId !== undefined);
  }
  
  // Ottieni l'etichetta del posto assegnato a un passeggero
  getAssignedSeatLabel(passengerId: number): string {
    const passenger = this.passengers.find(p => p.index === passengerId);
    if (passenger && passenger.assignedSeatId) {
      const seat = this.seats.find(s => s.id === passenger.assignedSeatId);
      if (seat) {
        return `${seat.rowNumber}${seat.seatLetter}`;
      }
    }
    return 'Nessun posto';
  }
  
  toggleSeatSelection(seat: Seat): void {
    console.log('✅ SEATS-SELECTION DEBUG - toggleSeatSelection() chiamato per posto:', seat.rowNumber + seat.seatLetter);
    
    if (seat.booked) {
      return; // Non si possono selezionare posti già prenotati
    }
    
    // Se il posto è già assegnato a questo passeggero, deselezionalo
    const currentPassenger = this.passengers.find(p => p.index === this.selectedPassengerIndex);
    if (!currentPassenger) {
      return;
    }
    
    if (seat.selected && seat.assignedPassenger && seat.assignedPassenger.index === currentPassenger.index) {
      // Deseleziona il posto
      seat.selected = false;
      seat.assignedPassenger = undefined;
      currentPassenger.assignedSeatId = undefined;
      // Reset della classe del biglietto a Economy quando non c'è posto selezionato
      currentPassenger.ticketClass = 'Economy';
      console.log(`🎫 Reset classe biglietto a Economy per passeggero ${currentPassenger.index}`);
    } 
    // Se il posto è assegnato a un altro passeggero, mostro un avviso
    else if (seat.selected && seat.assignedPassenger) {
      alert(`Questo posto è già assegnato a ${seat.assignedPassenger.salutation} ${seat.assignedPassenger.firstName} ${seat.assignedPassenger.lastName}`);
      return;
    }
    // Se il passeggero ha già un posto assegnato, deseleziono quello precedente e seleziono il nuovo
    else if (currentPassenger.assignedSeatId) {
      // Trova il posto precedentemente assegnato e deselezionalo
      const oldSeat = this.seats.find(s => s.id === currentPassenger.assignedSeatId);
      if (oldSeat) {
        oldSeat.selected = false;
        oldSeat.assignedPassenger = undefined;
      }
      
      // Seleziona il nuovo posto
      seat.selected = true;
      seat.assignedPassenger = currentPassenger;
      currentPassenger.assignedSeatId = seat.id;
      
      console.log('✅ SEATS-SELECTION DEBUG - Posto riassegnato manualmente:', seat.rowNumber + seat.seatLetter, 'per passeggero:', currentPassenger.index);
      
      // Assicuriamoci che la selezione manuale sia sempre attiva e salviamo il prezzo della compagnia
      localStorage.setItem('isSeatsManuallySelected', 'true');
      localStorage.setItem('seatSelectionPrice', (this.manualSeatPrice || 0).toFixed(2));
      
      console.log('✅ SEATS-SELECTION DEBUG - localStorage aggiornato dopo riassegnazione:');
      console.log('   - isSeatsManuallySelected:', localStorage.getItem('isSeatsManuallySelected'));
      console.log('   - seatSelectionPrice:', localStorage.getItem('seatSelectionPrice'));
      
      // Imposta la classe del biglietto in base alla classe del posto
      this.updatePassengerTicketClass(currentPassenger, seat);
    }
    // Altrimenti seleziona semplicemente il posto
    else {
      seat.selected = true;
      seat.assignedPassenger = currentPassenger;
      currentPassenger.assignedSeatId = seat.id;
      
      console.log('✅ SEATS-SELECTION DEBUG - Nuovo posto selezionato manualmente:', seat.rowNumber + seat.seatLetter, 'per passeggero:', currentPassenger.index);
      
      // Assicuriamoci che la selezione manuale sia sempre attiva e salviamo il prezzo della compagnia
      localStorage.setItem('isSeatsManuallySelected', 'true');
      localStorage.setItem('seatSelectionPrice', (this.manualSeatPrice || 0).toFixed(2));
      
      console.log('✅ SEATS-SELECTION DEBUG - localStorage aggiornato dopo nuova selezione:');
      console.log('   - isSeatsManuallySelected:', localStorage.getItem('isSeatsManuallySelected'));
      console.log('   - seatSelectionPrice:', localStorage.getItem('seatSelectionPrice'));
      
      // Imposta la classe del biglietto in base alla classe del posto
      this.updatePassengerTicketClass(currentPassenger, seat);
    }
    
    this.calculateTotalPrice();
  }
  
  isSeatAssignedToCurrentPassenger(seat: Seat): boolean {
    return seat.selected && 
           seat.assignedPassenger !== undefined && 
           seat.assignedPassenger.index === this.selectedPassengerIndex;
  }
  
  calculateTotalPrice(): void {
    this.totalPrice = this.seats
      .filter(seat => seat.selected)
      .reduce((total, seat) => total + seat.price, 0);
  }
  
  getRowsForClass(seatClass: 'first' | 'business' | 'economy'): number[] {
    const uniqueRows = new Set(
      this.seats
        .filter(seat => seat.seatClass === seatClass)
        .map(seat => seat.rowNumber)
    );
    return Array.from(uniqueRows).sort((a, b) => a - b);
  }
  
  getSeatsForRow(rowNumber: number): Seat[] {
    return this.seats.filter(seat => seat.rowNumber === rowNumber)
      .sort((a, b) => a.seatLetter.localeCompare(b.seatLetter));
  }
  
  // Verifica se tutti i passeggeri hanno un posto assegnato
  allPassengersHaveSeats(): boolean {
    return this.passengers.every(p => p.assignedSeatId !== undefined);
  }
  
  confirmSelection(): void {
    console.log('✅ SEATS-SELECTION DEBUG - confirmSelection() chiamato');
    console.log('✅ SEATS-SELECTION DEBUG - localStorage prima di conferma:');
    console.log('   - isSeatsManuallySelected:', localStorage.getItem('isSeatsManuallySelected'));
    console.log('   - seatSelectionPrice:', localStorage.getItem('seatSelectionPrice'));
    
    // Verifica se tutti i passeggeri hanno un posto assegnato
    if (!this.allPassengersHaveSeats()) {
      const unassigned = this.passengers.filter(p => p.assignedSeatId === undefined).length;
      alert(`Attenzione: ${unassigned} passeggeri non hanno ancora un posto assegnato. Assegna un posto a tutti i passeggeri prima di continuare.`);
      return;
    }
    
    // Prepara i dati dei posti selezionati includendo i passeggeri assegnati
    const selectedSeatsWithPassengers = this.seats
      .filter(seat => seat.selected)
      .map(seat => {
        return {
          ...seat,
          passengerName: seat.assignedPassenger ? 
            `${seat.assignedPassenger.salutation} ${seat.assignedPassenger.firstName} ${seat.assignedPassenger.lastName}` : 
            'Nessun passeggero'
        };
      });
    
    // Inizializza il breakdown dei prezzi basato sui posti selezionati
    this.priceService.initializePriceBreakdownFromSeats(selectedSeatsWithPassengers);
    
    // Salva i posti selezionati nel localStorage per usarli nella prossima pagina
    localStorage.setItem('selectedSeats', JSON.stringify(selectedSeatsWithPassengers));
    
    // Salva il prezzo della selezione manuale del posto (derivato dalla compagnia)
    const seatSelectionPrice = this.manualSeatPrice || 0;
    const totalSeatSelectionPrice = seatSelectionPrice * this.passengers.length;
    localStorage.setItem('seatSelectionPrice', seatSelectionPrice.toFixed(2));
    localStorage.setItem('totalSeatSelectionPrice', totalSeatSelectionPrice.toString());
    
    // Salva il flag che indica che i posti sono stati scelti manualmente
    localStorage.setItem('isSeatsManuallySelected', 'true');
    
    // IMPORTANTE: Salva anche i passeggeri aggiornati con i posti assegnati e le classi dei biglietti
    console.log('💾 Salvando passeggeri con classi biglietto aggiornate:');
    this.passengers.forEach((p, index) => {
      console.log(`Passeggero ${index + 1}: ${p.firstName} ${p.lastName} - Classe: ${p.ticketClass} - Posto: ${p.assignedSeatId || 'Nessuno'}`);
    });
    localStorage.setItem('passengers', JSON.stringify(this.passengers));
    
    // Redirect alla prossima pagina del flusso (ad es. bagagli)
    this.router.navigate(['/luggages']);
  }
  
  goBack(): void {
    this.router.navigate(['/seats']);
  }
  
  // Metodo per aggiornare la classe del biglietto in base alla classe del posto selezionato
  private updatePassengerTicketClass(passenger: Passenger, seat: Seat): void {
    let ticketClass = 'Economy'; // Default
    
    // Mappa la classe del posto alla classe del biglietto
    switch (seat.seatClass.toLowerCase()) {
      case 'economy':
        ticketClass = 'Economy';
        break;
      case 'business':
        ticketClass = 'Business';
        break;
      case 'first':
        ticketClass = 'First Class';
        break;
      default:
        ticketClass = 'Economy';
    }
    
    const previousClass = passenger.ticketClass;
    passenger.ticketClass = ticketClass;
    
    console.log(`🎫 Aggiornata classe biglietto per passeggero ${passenger.index}: ${previousClass} -> ${ticketClass} (posto ${seat.rowNumber}${seat.seatLetter})`);
  }
}
