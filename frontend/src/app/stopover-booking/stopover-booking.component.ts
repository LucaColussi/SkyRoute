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
  // Passeggeri e selezione corrente
  passengers: { index: number; firstName?: string; lastName?: string; salutation?: string }[] = [];
  selectedPassengerId: number = 1;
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
  // Selezioni extra per passeggero
  selectedFirstFlightExtrasByPassenger: { [passengerId: number]: { [extraId: number]: boolean } } = {};
  selectedSecondFlightExtrasByPassenger: { [passengerId: number]: { [extraId: number]: boolean } } = {};

  // Selezione posti primo volo (per passeggero)
  firstFlightSeatSelectionMap: { [passengerId: number]: 'auto' | 'manual' } = {};
  firstFlightAutoClassMap: { [passengerId: number]: 'economy' | 'business' | 'first' } = {};
  selectedFirstFlightSeatMap: { [passengerId: number]: string } = {};

  // Selezione posti secondo volo (per passeggero)
  secondFlightSeatSelectionMap: { [passengerId: number]: 'auto' | 'manual' } = {};
  secondFlightAutoClassMap: { [passengerId: number]: 'economy' | 'business' | 'first' } = {};
  selectedSecondFlightSeatMap: { [passengerId: number]: string } = {};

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

  // Prezzo unitario selezione manuale posto per ciascun volo (derivato dagli extra "Selezione posto manuale")
  manualSeatUnitPriceFirst: number = 0;
  manualSeatUnitPriceSecond: number = 0;

  constructor(
    private route: ActivatedRoute,
    public router: Router,
    private flightService: FlightService,
    private http: HttpClient
  ) {}

  ngOnInit(): void {
    // Carica passeggeri dal localStorage e inizializza strutture
    this.loadPassengers();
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

  private loadPassengers(): void {
    try {
      const stored = localStorage.getItem('passengers');
      if (stored) {
        const parsed = JSON.parse(stored);
        this.passengers = parsed.map((p: any) => ({
          index: p.index,
          firstName: p.firstName,
          lastName: p.lastName,
          salutation: p.salutation
        }));
        for (const p of this.passengers) {
          this.firstFlightSeatSelectionMap[p.index] = this.firstFlightSeatSelectionMap[p.index] || 'auto';
          this.firstFlightAutoClassMap[p.index] = this.firstFlightAutoClassMap[p.index] || 'economy';
          this.selectedFirstFlightSeatMap[p.index] = this.selectedFirstFlightSeatMap[p.index] || '';

          this.secondFlightSeatSelectionMap[p.index] = this.secondFlightSeatSelectionMap[p.index] || 'auto';
          this.secondFlightAutoClassMap[p.index] = this.secondFlightAutoClassMap[p.index] || 'economy';
          this.selectedSecondFlightSeatMap[p.index] = this.selectedSecondFlightSeatMap[p.index] || '';

          this.selectedFirstFlightExtrasByPassenger[p.index] = this.selectedFirstFlightExtrasByPassenger[p.index] || {};
          this.selectedSecondFlightExtrasByPassenger[p.index] = this.selectedSecondFlightExtrasByPassenger[p.index] || {};
        }
        if (this.passengers.length > 0) this.selectedPassengerId = this.passengers[0].index;
      }
    } catch (e) {
      console.error('Errore nel caricamento dei passeggeri:', e);
    }
  }

  // Carica prezzo unitario selezione manuale posto con fallback
  private updateManualSeatUnitPriceFromExtras(isFirst: boolean): void {
    const extras = isFirst ? this.firstFlightExtras : this.secondFlightExtras;
    if (!extras || extras.length === 0) return;
    const match = extras.find(e => e.name?.toLowerCase().includes('selezione posto manuale'));
    if (match && match.price > 0) {
      if (isFirst) {
        this.manualSeatUnitPriceFirst = match.price;
      } else {
        this.manualSeatUnitPriceSecond = match.price;
      }
    }
  }

  private cleanRemovedExtrasFromSelections(isFirst: boolean): void {
    const validIds = new Set((isFirst ? this.firstFlightExtras : this.secondFlightExtras).map(e => e.id));
    const targetMap = isFirst ? this.selectedFirstFlightExtrasByPassenger : this.selectedSecondFlightExtrasByPassenger;
    Object.keys(targetMap).forEach(pidStr => {
      const pid = parseInt(pidStr, 10);
      const extrasMap = targetMap[pid];
      if (!extrasMap) return;
      Object.keys(extrasMap).forEach(extraIdStr => {
        const extraId = parseInt(extraIdStr, 10);
        if (!validIds.has(extraId) && extrasMap[extraId]) {
          delete extrasMap[extraId];
        }
      });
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
            this.updateManualSeatUnitPriceFromExtras(true);
            // Rimuove l'extra di selezione posto manuale dalla lista visibile
            this.firstFlightExtras = this.firstFlightExtras.filter(e => !e.name?.toLowerCase().includes('selezione posto manuale'));
            this.cleanRemovedExtrasFromSelections(true);
          } else {
            this.secondFlightExtras = extras;
            this.updateManualSeatUnitPriceFromExtras(false);
            // Rimuove l'extra di selezione posto manuale dalla lista visibile
            this.secondFlightExtras = this.secondFlightExtras.filter(e => !e.name?.toLowerCase().includes('selezione posto manuale'));
            this.cleanRemovedExtrasFromSelections(false);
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
      // Salva info selezione manuale primo volo (prezzo unitario) per Payment
      const manualUsed = Object.values(this.firstFlightSeatSelectionMap).some(v => v === 'manual');
        if (manualUsed && this.manualSeatUnitPriceFirst > 0) {
          localStorage.setItem('seatSelection_firstFlight', JSON.stringify({ seatSelectionPrice: this.manualSeatUnitPriceFirst }));
      }
      this.currentStep = 'first-extras';
    }
  }

  proceedToSecondFlight(): void {
    if (this.canProceedToSecondFlight()) {
      // Salva info selezione manuale primo volo (assicurativo se cambiata negli extra)
      const manualUsed = Object.values(this.firstFlightSeatSelectionMap).some(v => v === 'manual');
      if (manualUsed && this.manualSeatUnitPriceFirst > 0) {
        localStorage.setItem('seatSelection_firstFlight', JSON.stringify({ seatSelectionPrice: this.manualSeatUnitPriceFirst }));
      }
      this.currentStep = 'second-flight';
    }
  }

  proceedToSecondFlightExtras(): void {
    if (this.canProceedToSecondFlightExtras()) {
      // Salva info selezione manuale secondo volo
      const manualUsed = Object.values(this.secondFlightSeatSelectionMap).some(v => v === 'manual');
        if (manualUsed && this.manualSeatUnitPriceSecond > 0) {
          localStorage.setItem('seatSelection_secondFlight', JSON.stringify({ seatSelectionPrice: this.manualSeatUnitPriceSecond }));
      }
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
      // Salva eventuale selezione manuale seconda tratta prima di pagamento
      const manualFirst = Object.values(this.firstFlightSeatSelectionMap).some(v => v === 'manual');
        if (manualFirst && this.manualSeatUnitPriceFirst > 0) {
          localStorage.setItem('seatSelection_firstFlight', JSON.stringify({ seatSelectionPrice: this.manualSeatUnitPriceFirst }));
      }
      const manualSecond = Object.values(this.secondFlightSeatSelectionMap).some(v => v === 'manual');
        if (manualSecond && this.manualSeatUnitPriceSecond > 0) {
          localStorage.setItem('seatSelection_secondFlight', JSON.stringify({ seatSelectionPrice: this.manualSeatUnitPriceSecond }));
      }
      // Prepara i dati per il pagamento
      const passengersData = this.passengers.map(p => {
        const firstSel = this.firstFlightSeatSelectionMap[p.index];
        const secondSel = this.secondFlightSeatSelectionMap[p.index];
        const firstSeat = this.selectedFirstFlightSeatMap[p.index] || '';
        const secondSeat = this.selectedSecondFlightSeatMap[p.index] || '';
        const firstAuto = this.firstFlightAutoClassMap[p.index];
        const secondAuto = this.secondFlightAutoClassMap[p.index];
        const firstClass = firstSel === 'manual' && firstSeat ? this.getSelectedSeatClass(firstSeat) : firstAuto;
        const secondClass = secondSel === 'manual' && secondSeat ? this.getSelectedSeatClass(secondSeat) : secondAuto;
        const firstExtrasIds = this.getSelectedExtrasForPassenger(this.selectedFirstFlightExtrasByPassenger[p.index]);
        const secondExtrasIds = this.getSelectedExtrasForPassenger(this.selectedSecondFlightExtrasByPassenger[p.index]);
        const firstExtrasTotal = this.sumExtrasPrice(firstExtrasIds, this.firstFlightExtras);
        const secondExtrasTotal = this.sumExtrasPrice(secondExtrasIds, this.secondFlightExtras);
        return {
          passengerId: p.index,
          firstFlight: {
            seatSelection: firstSel,
            autoClass: firstAuto,
            selectedSeat: firstSeat,
            ticketClass: firstClass,
            selectedExtras: firstExtrasIds,
            extrasTotal: firstExtrasTotal
          },
          secondFlight: {
            seatSelection: secondSel,
            autoClass: secondAuto,
            selectedSeat: secondSeat,
            ticketClass: secondClass,
            selectedExtras: secondExtrasIds,
            extrasTotal: secondExtrasTotal
          }
        };
      });

      // Costruisci le mappe posto -> id per entrambi i voli per consentire il salvataggio del posto manuale in /payment
      const firstFlightSeatMap = Object.fromEntries((this.firstFlightSeats || []).map(s => [`${s.rowNumber}${s.seatLetter}`, s.id]));
      const secondFlightSeatMap = Object.fromEntries((this.secondFlightSeats || []).map(s => [`${s.rowNumber}${s.seatLetter}`, s.id]));

      const stopoverData = {
        firstFlight: {
          id: this.firstFlightId,
          code: this.firstFlightCode,
          flight: this.firstFlight,
          seatSelection: 'custom',
          autoClass: 'economy',
          selectedSeat: '',
          selectedExtras: [],
          extrasTotal: this.getFirstFlightExtrasTotal(),
          seatMap: firstFlightSeatMap
        },
        secondFlight: {
          id: this.secondFlightId,
          code: this.secondFlightCode,
          flight: this.secondFlight,
          seatSelection: 'custom',
          autoClass: 'economy',
          selectedSeat: '',
          selectedExtras: [],
          extrasTotal: this.getSecondFlightExtrasTotal(),
          seatMap: secondFlightSeatMap
        },
        totalExtrasPrice: this.getTotalExtrasPrice(),
        isStopover: true,
        passengers: passengersData
      };

      // Salva i dati nel localStorage per il pagamento
      localStorage.setItem('stopoverBookingData', JSON.stringify(stopoverData));
      
      console.log('Proceeding to payment with stopover data:', stopoverData);
      
      // Naviga al pagamento
      this.router.navigate(['/payment'], { 
        queryParams: { isStopover: 'true' } 
      });
    }
  }

  // Validazione per procedere
  canProceedToFirstFlightExtras(): boolean {
    for (const p of this.passengers) {
      const sel = this.firstFlightSeatSelectionMap[p.index];
      if (sel === 'manual' && !this.selectedFirstFlightSeatMap[p.index]) {
        return false;
      }
    }
    return true;
  }

  canProceedToSecondFlight(): boolean {
    // Possiamo sempre procedere dalla selezione extra del primo volo
    return true;
  }

  canProceedToSecondFlightExtras(): boolean {
    for (const p of this.passengers) {
      const sel = this.secondFlightSeatSelectionMap[p.index];
      if (sel === 'manual' && !this.selectedSecondFlightSeatMap[p.index]) {
        return false;
      }
    }
    return true;
  }

  canProceedToPayment(): boolean {
    // Possiamo sempre procedere dalla selezione extra del secondo volo
    return true;
  }

  // Gestione selezione extra
  onFirstFlightSelectionModeChange(pid: number, mode: 'auto' | 'manual'): void {
    this.firstFlightSeatSelectionMap[pid] = mode;
    if (mode === 'auto') {
      // Liberiamo l'eventuale posto manuale selezionato per non bloccare altri passeggeri
      this.selectedFirstFlightSeatMap[pid] = '';
    }
  }

  onSecondFlightSelectionModeChange(pid: number, mode: 'auto' | 'manual'): void {
    this.secondFlightSeatSelectionMap[pid] = mode;
    if (mode === 'auto') {
      // Liberiamo l'eventuale posto manuale selezionato per non bloccare altri passeggeri
      this.selectedSecondFlightSeatMap[pid] = '';
    }
  }

  // Gestione selezione extra
  toggleFirstFlightExtra(extraId: number): void {
    const pid = this.selectedPassengerId;
    this.selectedFirstFlightExtrasByPassenger[pid] = this.selectedFirstFlightExtrasByPassenger[pid] || {};
    this.selectedFirstFlightExtrasByPassenger[pid][extraId] = !this.selectedFirstFlightExtrasByPassenger[pid][extraId];
  }

  toggleSecondFlightExtra(extraId: number): void {
    const pid = this.selectedPassengerId;
    this.selectedSecondFlightExtrasByPassenger[pid] = this.selectedSecondFlightExtrasByPassenger[pid] || {};
    this.selectedSecondFlightExtrasByPassenger[pid][extraId] = !this.selectedSecondFlightExtrasByPassenger[pid][extraId];
  }

  isFirstFlightExtraSelected(extraId: number): boolean {
    const pid = this.selectedPassengerId;
    return !!(this.selectedFirstFlightExtrasByPassenger[pid] && this.selectedFirstFlightExtrasByPassenger[pid][extraId]);
  }

  isSecondFlightExtraSelected(extraId: number): boolean {
    const pid = this.selectedPassengerId;
    return !!(this.selectedSecondFlightExtrasByPassenger[pid] && this.selectedSecondFlightExtrasByPassenger[pid][extraId]);
  }

  private getSelectedExtrasForPassenger(selectedExtras: { [key: number]: boolean } | undefined): number[] {
    if (!selectedExtras) return [];
    return Object.keys(selectedExtras)
      .filter(key => selectedExtras[parseInt(key)])
      .map(key => parseInt(key));
  }

  // Calcolo prezzi extra
  getFirstFlightExtrasTotal(): number {
    let total = 0;
    for (const p of this.passengers) {
      const ids = this.getSelectedExtrasForPassenger(this.selectedFirstFlightExtrasByPassenger[p.index]);
      total += this.sumExtrasPrice(ids, this.firstFlightExtras);
    }
    return total;
  }

  getSecondFlightExtrasTotal(): number {
    let total = 0;
    for (const p of this.passengers) {
      const ids = this.getSelectedExtrasForPassenger(this.selectedSecondFlightExtrasByPassenger[p.index]);
      total += this.sumExtrasPrice(ids, this.secondFlightExtras);
    }
    return total;
  }

  getTotalExtrasPrice(): number {
    return this.getFirstFlightExtrasTotal() + this.getSecondFlightExtrasTotal();
  }

  // Metodo per ottenere il prezzo totale della selezione posti manuale
  getTotalManualSeatPrice(): number {
    let total = 0;
    for (const p of this.passengers) {
      if (this.firstFlightSeatSelectionMap[p.index] === 'manual' && this.selectedFirstFlightSeatMap[p.index]) {
        total += this.getFirstFlightSeatPrice(this.selectedFirstFlightSeatMap[p.index]);
      }
      if (this.secondFlightSeatSelectionMap[p.index] === 'manual' && this.selectedSecondFlightSeatMap[p.index]) {
        total += this.getSecondFlightSeatPrice(this.selectedSecondFlightSeatMap[p.index]);
      }
    }
    return total;
  }

  // Metodo per ottenere il prezzo totale della selezione automatica per classe
  getTotalAutoClassPrice(): number {
    let total = 0;
    for (const p of this.passengers) {
      const firstClass = (this.firstFlightSeatSelectionMap[p.index] === 'manual' && this.selectedFirstFlightSeatMap[p.index])
        ? this.getSelectedSeatClass(this.selectedFirstFlightSeatMap[p.index])
        : this.firstFlightAutoClassMap[p.index] || 'economy';
      const secondClass = (this.secondFlightSeatSelectionMap[p.index] === 'manual' && this.selectedSecondFlightSeatMap[p.index])
        ? this.getSelectedSeatClass(this.selectedSecondFlightSeatMap[p.index])
        : this.secondFlightAutoClassMap[p.index] || 'economy';
      total += this.getFirstFlightClassPrice(firstClass) + this.getSecondFlightClassPrice(secondClass);
    }
    return total;
  }

  // Metodo per ottenere informazioni sui posti selezionati per il riepilogo
  getFirstFlightSeatInfoForCurrent(): { type: string; price: number; description: string } {
    const pid = this.selectedPassengerId;
    const sel = this.firstFlightSeatSelectionMap[pid];
    if (sel === 'auto') {
      const cls = this.firstFlightAutoClassMap[pid] || 'economy';
      return { type: 'auto', price: this.getFirstFlightClassPrice(cls), description: `Assegnazione automatica - ${cls.charAt(0).toUpperCase() + cls.slice(1)} Class` };
    }
    const seat = this.selectedFirstFlightSeatMap[pid];
    if (sel === 'manual' && seat) {
      const seatClass = this.getSelectedSeatClass(seat);
      return { type: 'manual', price: this.getFirstFlightSeatPrice(seat), description: `Posto selezionato: ${seat} (${seatClass.charAt(0).toUpperCase() + seatClass.slice(1)} Class)` };
    }
    return { type: 'none', price: 0, description: 'Nessun posto selezionato' };
  }

  getSecondFlightSeatInfoForCurrent(): { type: string; price: number; description: string } {
    const pid = this.selectedPassengerId;
    const sel = this.secondFlightSeatSelectionMap[pid];
    if (sel === 'auto') {
      const cls = this.secondFlightAutoClassMap[pid] || 'economy';
      return { type: 'auto', price: this.getSecondFlightClassPrice(cls), description: `Assegnazione automatica - ${cls.charAt(0).toUpperCase() + cls.slice(1)} Class` };
    }
    const seat = this.selectedSecondFlightSeatMap[pid];
    if (sel === 'manual' && seat) {
      const seatClass = this.getSelectedSeatClass(seat);
      return { type: 'manual', price: this.getSecondFlightSeatPrice(seat), description: `Posto selezionato: ${seat} (${seatClass.charAt(0).toUpperCase() + seatClass.slice(1)} Class)` };
    }
    return { type: 'none', price: 0, description: 'Nessun posto selezionato' };
  }

  // Selezione posti
  selectFirstFlightSeat(seat: string): void {
    const pid = this.selectedPassengerId;
    if (this.isFirstFlightSeatOccupied(seat)) {
      return;
    }
    if (this.isSeatAlreadyChosen('first', seat, pid)) {
      alert('Questo posto è già stato selezionato da un altro passeggero nella stessa prenotazione.');
      return;
    }
    if (!this.isFirstFlightSeatOccupied(seat) && !this.isSeatAlreadyChosen('first', seat, pid)) {
      this.selectedFirstFlightSeatMap[pid] = seat;
      const seatClass = this.getSelectedSeatClass(seat);
      console.log(`Posto selezionato primo volo [P${pid}]: ${seat}, Classe: ${seatClass}, Prezzo: ${this.getFirstFlightSeatPrice(seat)}€`);
    }
  }

  selectSecondFlightSeat(seat: string): void {
    const pid = this.selectedPassengerId;
    if (this.isSecondFlightSeatOccupied(seat)) {
      return;
    }
    if (this.isSeatAlreadyChosen('second', seat, pid)) {
      alert('Questo posto è già stato selezionato da un altro passeggero nella stessa prenotazione.');
      return;
    }
    if (!this.isSecondFlightSeatOccupied(seat) && !this.isSeatAlreadyChosen('second', seat, pid)) {
      this.selectedSecondFlightSeatMap[pid] = seat;
      const seatClass = this.getSelectedSeatClass(seat);
      console.log(`Posto selezionato secondo volo [P${pid}]: ${seat}, Classe: ${seatClass}, Prezzo: ${this.getSecondFlightSeatPrice(seat)}€`);
    }
  }

  private isSeatAlreadyChosen(which: 'first' | 'second', seat: string, currentPid: number): boolean {
    const map = which === 'first' ? this.selectedFirstFlightSeatMap : this.selectedSecondFlightSeatMap;
    return Object.entries(map).some(([pid, s]) => Number(pid) !== currentPid && s === seat);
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

  // Helper: un posto è disabilitato se occupato o selezionato da un altro passeggero
  isFirstFlightSeatDisabled(seat: string): boolean {
    return this.isFirstFlightSeatOccupied(seat) || this.isSeatAlreadyChosen('first', seat, this.selectedPassengerId);
  }

  isSecondFlightSeatDisabled(seat: string): boolean {
    return this.isSecondFlightSeatOccupied(seat) || this.isSeatAlreadyChosen('second', seat, this.selectedPassengerId);
  }

  // Ritorna l'id del passeggero che ha selezionato il posto (se presente)
  private getSeatOccupantId(which: 'first' | 'second', seat: string): number | null {
    const map = which === 'first' ? this.selectedFirstFlightSeatMap : this.selectedSecondFlightSeatMap;
    const found = Object.entries(map).find(([, s]) => s === seat);
    return found ? Number(found[0]) : null;
  }

  getFirstFlightSeatOccupant(seat: string): number | null {
    return this.getSeatOccupantId('first', seat);
  }

  getSecondFlightSeatOccupant(seat: string): number | null {
    return this.getSeatOccupantId('second', seat);
  }

  private isSeatChosenByOther(which: 'first' | 'second', seat: string, currentPid: number = this.selectedPassengerId): boolean {
    const occ = this.getSeatOccupantId(which, seat);
    return occ !== null && occ !== currentPid;
  }

  // Classi per un posto selezionato da un altro passeggero (tono 300 per coerenza con flusso singolo)
  private getSeatSelectedByOtherClass(seat: string): string {
    const row = parseInt(seat);
    if (this.firstClassRows.includes(row)) {
      return 'bg-purple-300 border-2 border-purple-500 ring-2 ring-purple-500 cursor-not-allowed';
    } else if (this.businessClassRows.includes(row)) {
      return 'bg-blue-300 border-2 border-blue-500 ring-2 ring-blue-500 cursor-not-allowed';
    } else {
      return 'bg-green-300 border-2 border-green-500 ring-2 ring-green-500 cursor-not-allowed';
    }
  }

  // Stili per i posti
  getFirstFlightSeatClass(seat: string): string {
    // Prenotato a DB → grigio
    if (this.isFirstFlightSeatOccupied(seat)) {
      return 'bg-gray-200 border-2 border-gray-400 cursor-not-allowed';
    }
    // Selezionato da altro passeggero in questa prenotazione → tono 300 con outline
    if (this.isSeatChosenByOther('first', seat)) {
      return this.getSeatSelectedByOtherClass(seat);
    }
    // Selezionato dal passeggero corrente → tono 400 con outline
    if (this.selectedFirstFlightSeatMap[this.selectedPassengerId] === seat) {
      return this.getSeatSelectedClass(seat);
    }
    // Disponibile
    return this.getSeatAvailableClass(seat);
  }

  getSecondFlightSeatClass(seat: string): string {
    // Prenotato a DB → grigio
    if (this.isSecondFlightSeatOccupied(seat)) {
      return 'bg-gray-200 border-2 border-gray-400 cursor-not-allowed';
    }
    // Selezionato da altro passeggero in questa prenotazione → tono 300 con outline
    if (this.isSeatChosenByOther('second', seat)) {
      return this.getSeatSelectedByOtherClass(seat);
    }
    // Selezionato dal passeggero corrente → tono 400 con outline
    if (this.selectedSecondFlightSeatMap[this.selectedPassengerId] === seat) {
      return this.getSeatSelectedClass(seat);
    }
    // Disponibile
    return this.getSeatAvailableClass(seat);
  }

  private getSeatAvailableClass(seat: string): string {
    const row = parseInt(seat);
    
    if (this.firstClassRows.includes(row)) {
      return 'bg-purple-200 hover:bg-purple-300';
    } else if (this.businessClassRows.includes(row)) {
      return 'bg-blue-200 hover:bg-blue-300';
    } else {
      return 'bg-green-200 hover:bg-green-300';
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
    const pid = this.selectedPassengerId;
    if (this.firstFlightSeatSelectionMap[pid] === 'manual' && this.selectedFirstFlightSeatMap[pid]) {
      return this.getSelectedSeatClass(this.selectedFirstFlightSeatMap[pid]);
    }
    return this.firstFlightAutoClassMap[pid] || 'economy';
  }

  // Metodo per ottenere la classe effettiva del secondo volo (manuale o automatica)
  getSecondFlightEffectiveClass(): string {
    const pid = this.selectedPassengerId;
    if (this.secondFlightSeatSelectionMap[pid] === 'manual' && this.selectedSecondFlightSeatMap[pid]) {
      return this.getSelectedSeatClass(this.selectedSecondFlightSeatMap[pid]);
    }
    return this.secondFlightAutoClassMap[pid] || 'economy';
  }

  private sumExtrasPrice(ids: number[], list: Extra[]): number {
    return ids.reduce((sum, id) => {
      const found = list.find(e => e.id === id);
      return sum + (found ? found.price : 0);
    }, 0);
  }
}
