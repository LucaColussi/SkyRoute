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
  seatClass: 'economy' | 'business' | 'first';
  selected: boolean;
  booked: boolean;
  price: number;
  assignedPassenger?: Passenger;
}

interface Passenger {
  type: string;
  ticketClass: string;
  index: number;
  salutation: string;
  firstName: string;
  lastName: string;
  assignedSeatId?: number;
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
  passengers: Passenger[] = [];
  
  selectedPassengerIndex: number = 1;
  
  airplaneConfig: AirplaneConfiguration | null = null;
  flight: Flight | null = null;
  airplaneRegistration: string = '';
  flightCode: string = '';
  flightId: number | null = null;
  
  maxSelectableSeats: number = 1;
  
  seatLetters: string[] = ['A', 'B', 'C', 'D', 'E', 'F'];
  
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
  manualSeatPrice: number = 0;
  
  constructor(
    private router: Router,
    private route: ActivatedRoute,
    private http: HttpClient,
    private priceService: PriceService
  ) {}
  
  ngOnInit(): void {
    const qp = this.route.snapshot.queryParams;
    const qpFlightId = qp['flightId'] ? parseInt(qp['flightId'], 10) : 0;
    const qpFlightCode = qp['flightCode'] || '';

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
    
    const savedPassengersString = localStorage.getItem('passengers');
    if (savedPassengersString) {
      try {
        const passengersData = JSON.parse(savedPassengersString);
        this.passengers = passengersData.map((p: any) => ({
          ...p,
          ticketClass: p.ticketClass || 'Economy'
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
    
    this.loadFlightDetails();
  }
  
  loadFlightDetails(): void {
    const endpoint = this.flightId && this.flightId > 0 
      ? `${environment.apiUrl}/public/flights/id/${this.flightId}`
      : `${environment.apiUrl}/public/flights/${this.flightCode}`;
    
    this.http.get<Flight>(endpoint).subscribe({
      next: (flight) => {
        this.flight = flight;
        this.flightId = flight.id;
        this.flightCode = flight.flightCode;

        try {
          this.priceService.saveSelectedFlight(flight);
        } catch (e) {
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
        
        this.flightInfo = {
          airline: flight.airline?.name || 'Compagnia sconosciuta',
          departure: flight.departureCity,
          arrival: flight.arrivalCity,
          flightCode: flight.flightCode,
          departureDate: new Date(flight.departureRealTime).toLocaleDateString('it-IT'),
          departureTime: new Date(flight.departureRealTime).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }),
          price: flight.economyPrice
        };
        this.http.get<any>(`${environment.apiUrl}/public/flights/${this.flightCode}/extras`).subscribe({
          next: (res) => {
            const manual = (res?.flightExtras || []).find((x: any) => x.name === 'Selezione posto manuale');
            this.manualSeatPrice = manual && typeof manual.price === 'number' ? manual.price : 0;
          },
          error: () => {
            this.manualSeatPrice = 0;
          }
        });
        
        this.http.get<any>(`${environment.apiUrl}/public/flights/${this.flightCode}/airplane`).subscribe({
          next: (airplane) => {
            this.airplaneRegistration = airplane.registration;
            this.airplaneConfig = airplane.configuration;
            this.flightId = airplane.flightId || this.flightId;
            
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
        this.seats = response.seats.map((seat: any) => {
          return {
            id: seat.id,
            rowNumber: seat.rowNumber,
            seatLetter: seat.seatLetter,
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
  
  selectPassenger(index: number): void {
    this.selectedPassengerIndex = index;
  }
  
  hasAssignedSeat(passengerId: number): boolean {
    return this.passengers.some(p => p.index === passengerId && p.assignedSeatId !== undefined);
  }
  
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
    
    if (seat.booked) {
      return;
    }
    
    const currentPassenger = this.passengers.find(p => p.index === this.selectedPassengerIndex);
    if (!currentPassenger) {
      return;
    }
    
    if (seat.selected && seat.assignedPassenger && seat.assignedPassenger.index === currentPassenger.index) {
      seat.selected = false;
      seat.assignedPassenger = undefined;
      currentPassenger.assignedSeatId = undefined;
      currentPassenger.ticketClass = 'Economy';
    } 
    else if (seat.selected && seat.assignedPassenger) {
      alert(`Questo posto è già assegnato a ${seat.assignedPassenger.salutation} ${seat.assignedPassenger.firstName} ${seat.assignedPassenger.lastName}`);
      return;
    }
    else if (currentPassenger.assignedSeatId) {
      const oldSeat = this.seats.find(s => s.id === currentPassenger.assignedSeatId);
      if (oldSeat) {
        oldSeat.selected = false;
        oldSeat.assignedPassenger = undefined;
      }
      
      seat.selected = true;
      seat.assignedPassenger = currentPassenger;
      currentPassenger.assignedSeatId = seat.id;
      
      
      localStorage.setItem('isSeatsManuallySelected', 'true');
      localStorage.setItem('seatSelectionPrice', (this.manualSeatPrice || 0).toFixed(2));
      
      
      this.updatePassengerTicketClass(currentPassenger, seat);
    }
    else {
      seat.selected = true;
      seat.assignedPassenger = currentPassenger;
      currentPassenger.assignedSeatId = seat.id;
      
      
      localStorage.setItem('isSeatsManuallySelected', 'true');
      localStorage.setItem('seatSelectionPrice', (this.manualSeatPrice || 0).toFixed(2));
      

      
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
  
  allPassengersHaveSeats(): boolean {
    return this.passengers.every(p => p.assignedSeatId !== undefined);
  }
  
  confirmSelection(): void {
    
    if (!this.allPassengersHaveSeats()) {
      const unassigned = this.passengers.filter(p => p.assignedSeatId === undefined).length;
      alert(`Attenzione: ${unassigned} passeggeri non hanno ancora un posto assegnato. Assegna un posto a tutti i passeggeri prima di continuare.`);
      return;
    }
    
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
    
    this.priceService.initializePriceBreakdownFromSeats(selectedSeatsWithPassengers);
    
    localStorage.setItem('selectedSeats', JSON.stringify(selectedSeatsWithPassengers));
    
    const seatSelectionPrice = this.manualSeatPrice || 0;
    const totalSeatSelectionPrice = seatSelectionPrice * this.passengers.length;
    localStorage.setItem('seatSelectionPrice', seatSelectionPrice.toFixed(2));
    localStorage.setItem('totalSeatSelectionPrice', totalSeatSelectionPrice.toString());
    
    localStorage.setItem('isSeatsManuallySelected', 'true');
    
    this.passengers.forEach((p, index) => {
      console.log(`Passeggero ${index + 1}: ${p.firstName} ${p.lastName} - Classe: ${p.ticketClass} - Posto: ${p.assignedSeatId || 'Nessuno'}`);
    });
    localStorage.setItem('passengers', JSON.stringify(this.passengers));
    
    this.router.navigate(['/luggages']);
  }
  
  goBack(): void {
    this.router.navigate(['/seats']);
  }
  
  private updatePassengerTicketClass(passenger: Passenger, seat: Seat): void {
    let ticketClass = 'Economy';
    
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
    
  }
}
