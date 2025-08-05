import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { FlightService, FlightWithStopover } from '../services/flight.service';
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

interface Extra {
  id: number;
  name: string;
  description: string;
  type: string;
  price: number;
  source?: string;
}

@Component({
  selector: 'app-stopover-booking',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './stopover-booking.component.html'
})
export class StopoverBookingComponent implements OnInit {
  stopoverFlight: FlightWithStopover | null = null;
  loading = true;
  error = '';

  // Gestione step del processo
  currentStep: 'first-flight' | 'first-extras' | 'second-flight' | 'second-extras' = 'first-flight';

  // Parametri dei voli
  firstFlightId = '';
  secondFlightId = '';
  firstFlightCode = '';
  secondFlightCode = '';

  // Dati dei voli dal database
  firstFlight: Flight | null = null;
  secondFlight: Flight | null = null;
  firstFlightAirplaneConfig: AirplaneConfiguration | null = null;
  secondFlightAirplaneConfig: AirplaneConfiguration | null = null;
  firstFlightSeats: Seat[] = [];
  secondFlightSeats: Seat[] = [];

  // Extra dei voli
  firstFlightExtras: Extra[] = [];
  secondFlightExtras: Extra[] = [];
  selectedFirstFlightExtras: { [key: number]: boolean } = {};
  selectedSecondFlightExtras: { [key: number]: boolean } = {};

  // Selezione posti primo volo
  firstFlightSeatSelection: 'auto' | 'manual' = 'auto';
  firstFlightAutoClass: 'economy' | 'business' | 'first' = 'economy';
  selectedFirstFlightSeat = '';

  // Selezione posti secondo volo
  secondFlightSeatSelection: 'auto' | 'manual' = 'auto';
  secondFlightAutoClass: 'economy' | 'business' | 'first' = 'economy';
  selectedSecondFlightSeat = '';

  // Prezzi classi (caricati dal database per la configurazione dell'aereo)
  firstFlightEconomyPrice = 0;
  firstFlightBusinessPrice = 0;
  firstFlightFirstClassPrice = 0;
  secondFlightEconomyPrice = 0;
  secondFlightBusinessPrice = 0;
  secondFlightFirstClassPrice = 0;

  // Configurazione aereo per la mappa posti (caricata dal database)
  firstClassRows: number[] = [];
  businessClassRows: number[] = [];
  economyClassRows: number[] = [];
  seatLetters = ['A', 'B', 'C', 'D', 'E', 'F'];

  constructor(
    private route: ActivatedRoute,
    public router: Router,
    private flightService: FlightService,
    private http: HttpClient
  ) {}

  ngOnInit(): void {
    // Recupera i parametri dalla query string
    this.route.queryParams.subscribe(params => {
      this.firstFlightId = params['firstFlightId'];
      this.secondFlightId = params['secondFlightId'];
      const isStopover = params['isStopover'];

      if (this.firstFlightId && this.secondFlightId && isStopover === 'true') {
        // Per ora simuliamo il caricamento, poi implementeremo la logica reale
        this.loadStopoverFlight(this.firstFlightId, this.secondFlightId);
      } else {
        this.error = 'Parametri del volo con scalo non validi';
        this.loading = false;
      }
    });
  }

  private loadStopoverFlight(firstFlightId: string, secondFlightId: string): void {
    // Carica i dati di entrambi i voli in parallelo
    const firstFlightPromise = this.loadFlightData(firstFlightId, true);
    const secondFlightPromise = this.loadFlightData(secondFlightId, false);

    Promise.all([firstFlightPromise, secondFlightPromise])
      .then(() => {
        this.loading = false;
        console.log('Dati voli caricati:', {
          firstFlight: this.firstFlight,
          secondFlight: this.secondFlight
        });
      })
      .catch((error) => {
        console.error('Errore nel caricamento dei dati dei voli:', error);
        this.error = 'Errore nel caricamento dei dati dei voli';
        this.loading = false;
      });
  }

  private async loadFlightData(flightId: string, isFirstFlight: boolean): Promise<void> {
    try {
      // Carica i dettagli del volo
      const flight = await this.http.get<Flight>(`${environment.apiUrl}/public/flights/id/${flightId}`).toPromise();
      
      if (!flight) {
        throw new Error(`Volo con ID ${flightId} non trovato`);
      }

      if (isFirstFlight) {
        this.firstFlight = flight;
        this.firstFlightCode = flight.flightCode;
      } else {
        this.secondFlight = flight;
        this.secondFlightCode = flight.flightCode;
      }

      // Carica i dettagli dell'aereo per questo volo
      const airplane = await this.http.get<any>(`${environment.apiUrl}/public/flights/${flight.flightCode}/airplane`).toPromise();
      
      if (airplane) {
        if (isFirstFlight) {
          this.firstFlightAirplaneConfig = airplane.configuration;
          // Imposta i prezzi dal primo volo
          this.firstFlightEconomyPrice = flight.economyPrice;
          this.firstFlightBusinessPrice = flight.businessPrice;
          this.firstFlightFirstClassPrice = flight.firstClassPrice;
          // Configura le righe delle classi
          this.setupClassRows(airplane.configuration);
        } else {
          this.secondFlightAirplaneConfig = airplane.configuration;
          // Imposta i prezzi dal secondo volo
          this.secondFlightEconomyPrice = flight.economyPrice;
          this.secondFlightBusinessPrice = flight.businessPrice;
          this.secondFlightFirstClassPrice = flight.firstClassPrice;
        }

        // Carica i posti dell'aereo
        const seatsResponse = await this.http.get<any>(`${environment.apiUrl}/public/airplane/${airplane.registration}/seats?flightId=${flight.id}`).toPromise();
        
        if (seatsResponse && seatsResponse.seats) {
          const seats = seatsResponse.seats.map((seat: any) => ({
            id: seat.id,
            rowNumber: seat.rowNumber,
            seatLetter: seat.seatLetter,
            hasMoreSpace: seat.hasMoreSpace,
            seatClass: seat.seatClass,
            selected: false,
            booked: seat.isBooked,
            price: seat.price
          }));

          if (isFirstFlight) {
            this.firstFlightSeats = seats;
          } else {
            this.secondFlightSeats = seats;
          }
        }

        // Carica gli extra del volo
        const extrasResponse = await this.http.get<any>(`${environment.apiUrl}/public/flights/${flight.flightCode}/extras`).toPromise();
        
        if (extrasResponse && extrasResponse.flightExtras) {
          const extras = extrasResponse.flightExtras.map((extra: any) => ({
            id: extra.id,
            name: extra.name,
            description: extra.description,
            type: extra.type,
            price: extra.price,
            source: extra.source
          }));

          if (isFirstFlight) {
            this.firstFlightExtras = extras;
          } else {
            this.secondFlightExtras = extras;
          }
        }
      }
    } catch (error) {
      console.error(`Errore nel caricamento del volo ${flightId}:`, error);
      throw error;
    }
  }

  private setupClassRows(config: AirplaneConfiguration): void {
    this.firstClassRows = [];
    this.businessClassRows = [];
    this.economyClassRows = [];

    let currentRow = 1;
    
    // First class
    for (let i = 0; i < config.firstClassRows; i++) {
      this.firstClassRows.push(currentRow);
      currentRow++;
    }

    // Business class
    for (let i = 0; i < config.businessClassRows; i++) {
      this.businessClassRows.push(currentRow);
      currentRow++;
    }

    // Economy class
    for (let i = 0; i < config.economyClassRows; i++) {
      this.economyClassRows.push(currentRow);
      currentRow++;
    }
  }

  // Metodo pubblico per navigare ai voli
  goBackToFlights(): void {
    this.router.navigate(['/flights']);
  }

  // Gestione navigazione tra step
  proceedToFirstFlightExtras(): void {
    if (this.canProceedToFirstFlightExtras()) {
      this.currentStep = 'first-extras';
    }
  }

  proceedToSecondFlight(): void {
    if (this.canProceedToSecondFlight()) {
      this.currentStep = 'second-flight';
    }
  }

  proceedToSecondFlightExtras(): void {
    if (this.canProceedToSecondFlightExtras()) {
      this.currentStep = 'second-extras';
    }
  }

  goBackToFirstFlight(): void {
    this.currentStep = 'first-flight';
  }

  goBackToFirstFlightExtras(): void {
    this.currentStep = 'first-extras';
  }

  goBackToSecondFlight(): void {
    this.currentStep = 'second-flight';
  }

  proceedToPayment(): void {
    if (this.canProceedToPayment()) {
      // Prepara i dati per il pagamento
      const stopoverData = {
        firstFlight: {
          id: this.firstFlightId,
          code: this.firstFlightCode,
          flight: this.firstFlight,
          seatSelection: this.firstFlightSeatSelection,
          autoClass: this.getFirstFlightEffectiveClass(), // Usa la classe effettiva (manuale o automatica)
          selectedSeat: this.selectedFirstFlightSeat,
          selectedExtras: this.getSelectedExtras(this.selectedFirstFlightExtras),
          extrasTotal: this.getFirstFlightExtrasTotal()
        },
        secondFlight: {
          id: this.secondFlightId,
          code: this.secondFlightCode,
          flight: this.secondFlight,
          seatSelection: this.secondFlightSeatSelection,
          autoClass: this.getSecondFlightEffectiveClass(), // Usa la classe effettiva (manuale o automatica)
          selectedSeat: this.selectedSecondFlightSeat,
          selectedExtras: this.getSelectedExtras(this.selectedSecondFlightExtras),
          extrasTotal: this.getSecondFlightExtrasTotal()
        },
        totalExtrasPrice: this.getTotalExtrasPrice(),
        isStopover: true
      };

      // Salva i dati nel localStorage per il pagamento
      localStorage.setItem('stopoverBookingData', JSON.stringify(stopoverData));
      
      console.log('Proceeding to payment with stopover data:', stopoverData);
      console.log('First flight effective class:', this.getFirstFlightEffectiveClass());
      console.log('Second flight effective class:', this.getSecondFlightEffectiveClass());
      console.log('First flight seat selection:', this.firstFlightSeatSelection);
      console.log('Second flight seat selection:', this.secondFlightSeatSelection);
      console.log('Selected first flight seat:', this.selectedFirstFlightSeat);
      console.log('Selected second flight seat:', this.selectedSecondFlightSeat);
      
      // Naviga al pagamento
      this.router.navigate(['/payment'], { 
        queryParams: { isStopover: 'true' } 
      });
    }
  }

  // Validazione per procedere
  canProceedToFirstFlightExtras(): boolean {
    if (this.firstFlightSeatSelection === 'auto') {
      return true; // La classe è già impostata di default
    }
    return this.firstFlightSeatSelection === 'manual' && this.selectedFirstFlightSeat !== '';
  }

  canProceedToSecondFlight(): boolean {
    // Possiamo sempre procedere dalla selezione extra del primo volo
    return true;
  }

  canProceedToSecondFlightExtras(): boolean {
    if (this.secondFlightSeatSelection === 'auto') {
      return true; // La classe è già impostata di default
    }
    return this.secondFlightSeatSelection === 'manual' && this.selectedSecondFlightSeat !== '';
  }

  canProceedToPayment(): boolean {
    // Possiamo sempre procedere dalla selezione extra del secondo volo
    return true;
  }

  // Gestione selezione extra
  toggleFirstFlightExtra(extraId: number): void {
    this.selectedFirstFlightExtras[extraId] = !this.selectedFirstFlightExtras[extraId];
  }

  toggleSecondFlightExtra(extraId: number): void {
    this.selectedSecondFlightExtras[extraId] = !this.selectedSecondFlightExtras[extraId];
  }

  isFirstFlightExtraSelected(extraId: number): boolean {
    return !!this.selectedFirstFlightExtras[extraId];
  }

  isSecondFlightExtraSelected(extraId: number): boolean {
    return !!this.selectedSecondFlightExtras[extraId];
  }

  getSelectedExtras(selectedExtras: { [key: number]: boolean }): number[] {
    return Object.keys(selectedExtras)
      .filter(key => selectedExtras[parseInt(key)])
      .map(key => parseInt(key));
  }

  // Calcolo prezzi extra
  getFirstFlightExtrasTotal(): number {
    return this.firstFlightExtras
      .filter(extra => this.isFirstFlightExtraSelected(extra.id))
      .reduce((total, extra) => total + extra.price, 0);
  }

  getSecondFlightExtrasTotal(): number {
    return this.secondFlightExtras
      .filter(extra => this.isSecondFlightExtraSelected(extra.id))
      .reduce((total, extra) => total + extra.price, 0);
  }

  getTotalExtrasPrice(): number {
    return this.getFirstFlightExtrasTotal() + this.getSecondFlightExtrasTotal();
  }

  // Metodo per ottenere il prezzo totale della selezione posti manuale
  getTotalManualSeatPrice(): number {
    let total = 0;
    
    if (this.firstFlightSeatSelection === 'manual' && this.selectedFirstFlightSeat) {
      total += this.getFirstFlightSeatPrice(this.selectedFirstFlightSeat);
    }
    
    if (this.secondFlightSeatSelection === 'manual' && this.selectedSecondFlightSeat) {
      total += this.getSecondFlightSeatPrice(this.selectedSecondFlightSeat);
    }
    
    return total;
  }

  // Metodo per ottenere il prezzo totale della selezione automatica per classe
  getTotalAutoClassPrice(): number {
    let total = 0;
    
    if (this.firstFlightSeatSelection === 'auto') {
      total += this.getFirstFlightClassPrice(this.firstFlightAutoClass);
    } else if (this.firstFlightSeatSelection === 'manual' && this.selectedFirstFlightSeat) {
      total += this.getFirstFlightClassPrice(this.getSelectedSeatClass(this.selectedFirstFlightSeat));
    }
    
    if (this.secondFlightSeatSelection === 'auto') {
      total += this.getSecondFlightClassPrice(this.secondFlightAutoClass);
    } else if (this.secondFlightSeatSelection === 'manual' && this.selectedSecondFlightSeat) {
      total += this.getSecondFlightClassPrice(this.getSelectedSeatClass(this.selectedSecondFlightSeat));
    }
    
    return total;
  }

  // Metodo per ottenere informazioni sui posti selezionati per il riepilogo
  getFirstFlightSeatInfo(): { type: string; price: number; description: string } {
    if (this.firstFlightSeatSelection === 'auto') {
      return {
        type: 'auto',
        price: this.getFirstFlightClassPrice(this.firstFlightAutoClass),
        description: `Assegnazione automatica - ${this.firstFlightAutoClass.charAt(0).toUpperCase() + this.firstFlightAutoClass.slice(1)} Class`
      };
    } else if (this.selectedFirstFlightSeat) {
      const seatClass = this.getSelectedSeatClass(this.selectedFirstFlightSeat);
      return {
        type: 'manual',
        price: this.getFirstFlightSeatPrice(this.selectedFirstFlightSeat),
        description: `Posto selezionato: ${this.selectedFirstFlightSeat} (${seatClass.charAt(0).toUpperCase() + seatClass.slice(1)} Class)`
      };
    }
    return { type: 'none', price: 0, description: 'Nessun posto selezionato' };
  }

  getSecondFlightSeatInfo(): { type: string; price: number; description: string } {
    if (this.secondFlightSeatSelection === 'auto') {
      return {
        type: 'auto',
        price: this.getSecondFlightClassPrice(this.secondFlightAutoClass),
        description: `Assegnazione automatica - ${this.secondFlightAutoClass.charAt(0).toUpperCase() + this.secondFlightAutoClass.slice(1)} Class`
      };
    } else if (this.selectedSecondFlightSeat) {
      const seatClass = this.getSelectedSeatClass(this.selectedSecondFlightSeat);
      return {
        type: 'manual',
        price: this.getSecondFlightSeatPrice(this.selectedSecondFlightSeat),
        description: `Posto selezionato: ${this.selectedSecondFlightSeat} (${seatClass.charAt(0).toUpperCase() + seatClass.slice(1)} Class)`
      };
    }
    return { type: 'none', price: 0, description: 'Nessun posto selezionato' };
  }

  // Selezione posti
  selectFirstFlightSeat(seat: string): void {
    if (!this.isFirstFlightSeatOccupied(seat)) {
      this.selectedFirstFlightSeat = seat;
      const seatClass = this.getSelectedSeatClass(seat);
      console.log(`Posto selezionato primo volo: ${seat}, Classe: ${seatClass}, Prezzo: ${this.getFirstFlightSeatPrice(seat)}€`);
    }
  }

  selectSecondFlightSeat(seat: string): void {
    if (!this.isSecondFlightSeatOccupied(seat)) {
      this.selectedSecondFlightSeat = seat;
      const seatClass = this.getSelectedSeatClass(seat);
      console.log(`Posto selezionato secondo volo: ${seat}, Classe: ${seatClass}, Prezzo: ${this.getSecondFlightSeatPrice(seat)}€`);
    }
  }

  // Verifica se un posto è occupato
  isFirstFlightSeatOccupied(seat: string): boolean {
    const row = parseInt(seat);
    const letter = seat.slice(-1);
    const seatData = this.firstFlightSeats.find(s => s.rowNumber === row && s.seatLetter === letter);
    return seatData ? seatData.booked : false;
  }

  isSecondFlightSeatOccupied(seat: string): boolean {
    const row = parseInt(seat);
    const letter = seat.slice(-1);
    const seatData = this.secondFlightSeats.find(s => s.rowNumber === row && s.seatLetter === letter);
    return seatData ? seatData.booked : false;
  }

  // Stili per i posti
  getFirstFlightSeatClass(seat: string): string {
    if (this.isFirstFlightSeatOccupied(seat)) {
      return 'bg-gray-200 border-2 border-gray-400 cursor-not-allowed';
    } else if (this.selectedFirstFlightSeat === seat) {
      return this.getSeatSelectedClass(seat);
    } else {
      return this.getSeatAvailableClass(seat);
    }
  }

  getSecondFlightSeatClass(seat: string): string {
    if (this.isSecondFlightSeatOccupied(seat)) {
      return 'bg-gray-200 border-2 border-gray-400 cursor-not-allowed';
    } else if (this.selectedSecondFlightSeat === seat) {
      return this.getSeatSelectedClass(seat);
    } else {
      return this.getSeatAvailableClass(seat);
    }
  }

  private getSeatAvailableClass(seat: string): string {
    const row = parseInt(seat);
    
    if (this.firstClassRows.includes(row)) {
      return 'bg-purple-200 border-2 border-purple-500 hover:bg-purple-300';
    } else if (this.businessClassRows.includes(row)) {
      return 'bg-blue-200 border-2 border-blue-500 hover:bg-blue-300';
    } else {
      return 'bg-green-200 border-2 border-green-500 hover:bg-green-300';
    }
  }

  private getSeatSelectedClass(seat: string): string {
    const row = parseInt(seat);
    
    if (this.firstClassRows.includes(row)) {
      return 'bg-purple-400 border-2 border-purple-700 ring-2 ring-purple-700';
    } else if (this.businessClassRows.includes(row)) {
      return 'bg-blue-400 border-2 border-blue-700 ring-2 ring-blue-700';
    } else {
      return 'bg-green-400 border-2 border-green-700 ring-2 ring-green-700';
    }
  }

  // Metodi per ottenere i prezzi corretti per ogni volo
  getFirstFlightEconomyPrice(): number {
    return this.firstFlightEconomyPrice;
  }

  getFirstFlightBusinessPrice(): number {
    return this.firstFlightBusinessPrice;
  }

  getFirstFlightFirstClassPrice(): number {
    return this.firstFlightFirstClassPrice;
  }

  getSecondFlightEconomyPrice(): number {
    return this.secondFlightEconomyPrice;
  }

  getSecondFlightBusinessPrice(): number {
    return this.secondFlightBusinessPrice;
  }

  getSecondFlightFirstClassPrice(): number {
    return this.secondFlightFirstClassPrice;
  }

  // Metodo per ottenere il prezzo di un posto specifico dal database
  getFirstFlightSeatPrice(seat: string): number {
    const row = parseInt(seat);
    const letter = seat.slice(-1);
    const seatData = this.firstFlightSeats.find(s => s.rowNumber === row && s.seatLetter === letter);
    return seatData ? seatData.price : 0;
  }

  getSecondFlightSeatPrice(seat: string): number {
    const row = parseInt(seat);
    const letter = seat.slice(-1);
    const seatData = this.secondFlightSeats.find(s => s.rowNumber === row && s.seatLetter === letter);
    return seatData ? seatData.price : 0;
  }

  // Metodo per ottenere il prezzo di una classe specifica per il primo volo
  getFirstFlightClassPrice(className: string): number {
    switch (className?.toLowerCase()) {
      case 'economy':
        return this.firstFlightEconomyPrice;
      case 'business':
        return this.firstFlightBusinessPrice;
      case 'first':
      case 'firstclass':
        return this.firstFlightFirstClassPrice;
      default:
        return this.firstFlightEconomyPrice;
    }
  }

  // Metodo per ottenere il prezzo di una classe specifica per il secondo volo
  getSecondFlightClassPrice(className: string): number {
    switch (className?.toLowerCase()) {
      case 'economy':
        return this.secondFlightEconomyPrice;
      case 'business':
        return this.secondFlightBusinessPrice;
      case 'first':
      case 'firstclass':
        return this.secondFlightFirstClassPrice;
      default:
        return this.secondFlightEconomyPrice;
    }
  }

  // Metodo per ottenere la classe di un posto selezionato
  private getSelectedSeatClass(seat: string): string {
    const row = parseInt(seat);
    
    if (this.firstClassRows.includes(row)) {
      return 'first';
    } else if (this.businessClassRows.includes(row)) {
      return 'business';
    } else {
      return 'economy';
    }
  }

  // Metodo per ottenere la classe effettiva del primo volo (manuale o automatica)
  getFirstFlightEffectiveClass(): string {
    if (this.firstFlightSeatSelection === 'manual' && this.selectedFirstFlightSeat) {
      return this.getSelectedSeatClass(this.selectedFirstFlightSeat);
    } else {
      return this.firstFlightAutoClass;
    }
  }

  // Metodo per ottenere la classe effettiva del secondo volo (manuale o automatica)
  getSecondFlightEffectiveClass(): string {
    if (this.secondFlightSeatSelection === 'manual' && this.selectedSecondFlightSeat) {
      return this.getSelectedSeatClass(this.selectedSecondFlightSeat);
    } else {
      return this.secondFlightAutoClass;
    }
  }
}
