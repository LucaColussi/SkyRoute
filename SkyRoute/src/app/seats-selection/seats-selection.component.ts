import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { HttpClient, HttpClientModule } from '@angular/common/http';
import { environment } from '../../environments/environment';

interface Seat {
  id: number;
  rowNumber: number;
  seatLetter: string;
  hasMoreSpace: boolean;
  seatClass: 'economy' | 'business' | 'first';
  selected: boolean;
  booked: boolean;
  price: number;
}

interface AirplaneConfiguration {
  totalRows: number;
  seatsPerRow: number;
  firstClassRows: number;
  businessClassRows: number;
  economyClassRows: number;
  firstClassPrice: number;
  businessClassPrice: number;
  economyClassPrice: number;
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
  imports: [CommonModule, RouterModule, FormsModule, HttpClientModule],
  templateUrl: './seats-selection.component.html',
  styleUrls: ['./seats-selection.component.css']
})
export class SeatsSelectionComponent implements OnInit {
  seats: Seat[] = [];
  selectedSeats: Seat[] = [];
  
  airplaneConfig: AirplaneConfiguration | null = null;
  flight: Flight | null = null;
  airplaneRegistration: string = '';
  flightCode: string = '';
  flightId: number | null = null;
  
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
  
  constructor(
    private router: Router,
    private route: ActivatedRoute,
    private http: HttpClient
  ) {}
  
  ngOnInit(): void {
    // Ottieni il codice del volo dai parametri della rotta o dal localStorage
    this.flightCode = this.route.snapshot.queryParams['flightCode'] || localStorage.getItem('selectedFlightCode') || '';
    this.flightId = parseInt(localStorage.getItem('selectedFlightId') || '0', 10);
    
    if (!this.flightCode && !this.flightId) {
      this.error = 'Nessun volo selezionato';
      this.loading = false;
      return;
    }
    
    // Carica i dettagli del volo
    this.loadFlightDetails();
  }
  
  loadFlightDetails(): void {
    this.http.get<Flight>(`${environment.apiUrl}/public/flights/${this.flightCode}`).subscribe({
      next: (flight) => {
        this.flight = flight;
        this.flightId = flight.id;
        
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
  
  toggleSeatSelection(seat: Seat): void {
    if (seat.booked) {
      return; // Non si possono selezionare posti già prenotati
    }
    
    seat.selected = !seat.selected;
    
    if (seat.selected) {
      this.selectedSeats.push(seat);
    } else {
      const index = this.selectedSeats.findIndex(s => s.id === seat.id);
      if (index !== -1) {
        this.selectedSeats.splice(index, 1);
      }
    }
    
    this.calculateTotalPrice();
  }
  
  calculateTotalPrice(): void {
    this.totalPrice = this.selectedSeats.reduce((total, seat) => total + seat.price, 0);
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
  
  confirmSelection(): void {
    if (this.selectedSeats.length === 0) {
      alert('Seleziona almeno un posto prima di continuare');
      return;
    }
    
    // Salva i posti selezionati nel localStorage per usarli nella prossima pagina
    localStorage.setItem('selectedSeats', JSON.stringify(this.selectedSeats));
    localStorage.setItem('seatsPrice', this.totalPrice.toString());
    
    // Redirect alla prossima pagina del flusso (ad es. bagagli)
    this.router.navigate(['/luggages']);
  }
  
  goBack(): void {
    this.router.navigate(['/seats']);
  }
}
