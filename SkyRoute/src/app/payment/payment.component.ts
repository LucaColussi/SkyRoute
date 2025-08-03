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
  airportType?: 'departure' | 'arrival';
}

interface PaymentForm {
  cardNumber: string;
  expiryDate: string;
  cvv: string;
  cardHolderName: string;
  billingAddress: {
    street: string;
    city: string;
    postalCode: string;
    country: string;
  };
}

@Component({
  selector: 'app-payment',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    FormsModule
  ],
  templateUrl: './payment.component.html',
  styleUrls: ['./payment.component.css'],
})
export class PaymentComponent implements OnInit {
  // Passeggeri e dati del volo
  passengers: Passenger[] = [];
  flightData = {
    airlineName: 'Ryanair Airlines',
    departureCity: 'Roma',
    arrivalCity: 'Parigi',
    departureTime: '5 Maggio 2025',
    arrivalTime: '10 Maggio 2025',
    flightCode: '',
    flightId: 0,
    departureAirportId: 1,
    arrivalAirportId: 2
  };
  
  // Dati per voli con scalo
  isStopoverFlight = false;
  stopoverData: any = null;
  
  // Extra della compagnia aerea e dell'aeroporto
  airlineExtras: Extra[] = [];
  airportExtras: Extra[] = [];
  
  // Form di pagamento
  paymentForm: PaymentForm = {
    cardNumber: '',
    expiryDate: '',
    cvv: '',
    cardHolderName: '',
    billingAddress: {
      street: '',
      city: '',
      postalCode: '',
      country: 'Italia'
    }
  };
  
  // Stato del componente
  loading = false;
  error: string | null = null;
  successMessage: string | null = null;
  
  // Prezzi
  baseTicketPrice: number = 0;
  totalExtrasPrice: number = 0;
  seatSelectionPrice: number = 0;
  totalPrice: number = 0;

  constructor(
    private http: HttpClient,
    private router: Router,
    private priceService: PriceService
  ) {}

  ngOnInit(): void {
    this.loadPassengersFromLocalStorage();
    this.loadFlightData();
    this.loadExtrasData();
    this.handleRandomSeatAssignment();
    this.loadSeatSelectionData(); // Chiamato dopo handleRandomSeatAssignment per avere i dati aggiornati
    this.calculateTotalPrice();
  }
  
  // Nuova funzione per gestire l'assegnazione casuale dei posti
  handleRandomSeatAssignment(): void {
    const isSeatsManuallySelected = localStorage.getItem('isSeatsManuallySelected') === 'true';
    const selectedRandomClass = localStorage.getItem('selectedRandomClass');
    
    console.log('🎲 PAYMENT DEBUG - handleRandomSeatAssignment():');
    console.log('🎲 PAYMENT DEBUG - isSeatsManuallySelected:', isSeatsManuallySelected);
    console.log('🎲 PAYMENT DEBUG - selectedRandomClass:', selectedRandomClass);
    
    if (!isSeatsManuallySelected && selectedRandomClass) {
      console.log('🎲 PAYMENT DEBUG - Assegnazione casuale richiesta per classe:', selectedRandomClass);
      
      // Aggiorna i passeggeri per l'assegnazione automatica
      this.passengers.forEach((passenger, index) => {
        // Imposta la classe del biglietto e l'assegnazione automatica
        passenger.ticketClass = this.capitalizeFirstLetter(selectedRandomClass);
        passenger.assignedSeatId = -1; // -1 indica assegnazione automatica
        
        console.log(`🎲 PAYMENT DEBUG - Passeggero ${index + 1}:`, {
          nome: `${passenger.firstName} ${passenger.lastName}`,
          ticketClass: passenger.ticketClass,
          assignedSeatId: passenger.assignedSeatId,
          isAutoAssignment: true
        });
      });
      
      // Aggiorna il localStorage con i passeggeri modificati
      localStorage.setItem('passengers', JSON.stringify(this.passengers));
      
      // Pulisce il localStorage della classe selezionata
      localStorage.removeItem('selectedRandomClass');
    } else if (isSeatsManuallySelected) {
      console.log('🎯 PAYMENT DEBUG - Selezione manuale dei posti confermata');
    } else {
      console.log('🔄 PAYMENT DEBUG - Nessuna selezione speciale di posti');
    }
  }
  
  // Utility function per capitalizzare la prima lettera
  capitalizeFirstLetter(string: string): string {
    return string.charAt(0).toUpperCase() + string.slice(1);
  }
  
  loadPassengersFromLocalStorage(): void {
    const passengersString = localStorage.getItem('passengers');
    if (passengersString) {
      try {
        const passengersData = JSON.parse(passengersString);
        // Assicuriamoci che ogni passeggero abbia il campo ticketClass
        this.passengers = passengersData.map((p: any) => ({
          ...p,
          ticketClass: p.ticketClass || 'Economy' // Default se manca
        }));
      } catch (error) {
        console.error('Errore nel parsing dei passeggeri:', error);
        this.error = 'Errore nel recupero dei dati dei passeggeri';
      }
    } else {
      this.error = 'Nessun passeggero trovato. Tornare alla pagina precedente.';
    }
  }
  
  loadFlightData(): void {
    // Prima verifica se si tratta di un volo con scalo
    this.stopoverData = this.priceService.getStopoverData();
    this.isStopoverFlight = !!this.stopoverData;
    
    console.log('📄 PAYMENT DEBUG - loadFlightData():');
    console.log('📄 isStopoverFlight:', this.isStopoverFlight);
    console.log('📄 stopoverData:', this.stopoverData);
    
    if (this.isStopoverFlight && this.stopoverData) {
      // Per voli con scalo, usa i dati dal PriceService
      this.flightData.flightCode = `${this.stopoverData.firstFlight.flightCode} + ${this.stopoverData.secondFlight.flightCode}`;
      this.flightData.airlineName = this.stopoverData.firstFlight.airlineName;
      this.flightData.departureCity = this.stopoverData.firstFlight.departureCity;
      this.flightData.arrivalCity = this.stopoverData.secondFlight.arrivalCity;
      this.flightData.departureTime = this.stopoverData.firstFlight.departureTime;
      this.flightData.arrivalTime = this.stopoverData.secondFlight.arrivalTime;
      
      // Usa il prezzo totale calcolato dal PriceService
      this.baseTicketPrice = this.priceService.getTotalPriceUpToNow();
      
      console.log('✈️ PAYMENT DEBUG - Volo con scalo configurato:');
      console.log('   - Primo volo:', this.stopoverData.firstFlight.flightCode);
      console.log('   - Secondo volo:', this.stopoverData.secondFlight.flightCode);
      console.log('   - Prezzo totale:', this.baseTicketPrice);
    } else {
      // Gestione volo singolo (codice esistente)
      const flightId = localStorage.getItem('selectedFlightId');
      const flightCode = localStorage.getItem('selectedFlightCode');
      const basePrice = localStorage.getItem('baseTicketPrice');
      
      if (flightId) {
        this.flightData.flightId = parseInt(flightId, 10);
      }
      
      if (flightCode) {
        this.flightData.flightCode = flightCode;
      }
      
      if (basePrice) {
        this.baseTicketPrice = parseFloat(basePrice);
      }
      
      console.log('✈️ PAYMENT DEBUG - Volo singolo configurato:');
      console.log('   - Flight ID:', this.flightData.flightId);
      console.log('   - Flight Code:', this.flightData.flightCode);
      console.log('   - Base Price:', this.baseTicketPrice);
    }
  }
  
  loadExtrasData(): void {
    // Carica gli extra dal localStorage se disponibili
    const airlineExtrasString = localStorage.getItem('airlineExtras');
    const airportExtrasString = localStorage.getItem('airportExtras');
    
    if (airlineExtrasString) {
      try {
        this.airlineExtras = JSON.parse(airlineExtrasString);
      } catch (error) {
        console.error('Errore nel parsing degli extra della compagnia:', error);
      }
    }
    
    if (airportExtrasString) {
      try {
        this.airportExtras = JSON.parse(airportExtrasString);
      } catch (error) {
        console.error('Errore nel parsing degli extra dell\'aeroporto:', error);
      }
    }
  }
  
  loadSeatSelectionData(): void {
    // Carica i dati della selezione dei posti
    if (this.isStopoverFlight) {
      // Per voli con scalo, calcola il prezzo basandosi sui dati separati per ogni volo
      this.seatSelectionPrice = this.calculateStopoverSeatPrice();
      console.log('🪑 PAYMENT DEBUG - Volo con scalo: prezzo totale posti calcolato:', this.seatSelectionPrice);
    } else {
      // Volo singolo (comportamento esistente)
      const isSeatsManuallySelected = localStorage.getItem('isSeatsManuallySelected') === 'true';
      const seatSelectionPriceStr = localStorage.getItem('seatSelectionPrice');
      
      if (isSeatsManuallySelected && seatSelectionPriceStr) {
        this.seatSelectionPrice = parseFloat(seatSelectionPriceStr) * this.getManuallySelectedSeatsCount();
        console.log('🪑 PAYMENT DEBUG - Volo singolo: prezzo posti normale:', this.seatSelectionPrice);
      } else {
        this.seatSelectionPrice = 0;
      }
    }
  }

  // Calcola il prezzo totale per la selezione posti nei voli con scalo
  private calculateStopoverSeatPrice(): number {
    let totalPrice = 0;
    const passengerCount = this.getManuallySelectedSeatsCount() || this.passengers.length;

    // Controlla primo volo
    const firstFlightData = this.getStopoverSeatSelection('first');
    if (firstFlightData && firstFlightData.isManuallySelected) {
      totalPrice += parseFloat(firstFlightData.seatSelectionPrice) * passengerCount;
      console.log('🪑 STOPOVER DEBUG - Primo volo: selezione manuale, prezzo aggiunto:', parseFloat(firstFlightData.seatSelectionPrice) * passengerCount);
    } else {
      console.log('🪑 STOPOVER DEBUG - Primo volo: selezione automatica, prezzo 0');
    }

    // Controlla secondo volo
    const secondFlightData = this.getStopoverSeatSelection('second');
    if (secondFlightData && secondFlightData.isManuallySelected) {
      totalPrice += parseFloat(secondFlightData.seatSelectionPrice) * passengerCount;
      console.log('🪑 STOPOVER DEBUG - Secondo volo: selezione manuale, prezzo aggiunto:', parseFloat(secondFlightData.seatSelectionPrice) * passengerCount);
    } else {
      console.log('🪑 STOPOVER DEBUG - Secondo volo: selezione automatica, prezzo 0');
    }

    console.log('🪑 STOPOVER DEBUG - Prezzo totale calcolato:', totalPrice);
    return totalPrice;
  }

  // Recupera le informazioni di selezione posti per voli con scalo
  private getStopoverSeatSelection(flightStep: 'first' | 'second'): {isManuallySelected: boolean, seatSelectionPrice: string} | null {
    const storageKey = `seatSelection_${flightStep}Flight`;
    const data = localStorage.getItem(storageKey);
    
    if (data) {
      try {
        const parsed = JSON.parse(data);
        return {
          isManuallySelected: parsed.isManuallySelected,
          seatSelectionPrice: parsed.seatSelectionPrice
        };
      } catch (e) {
        console.error(`Errore nel parsing di ${storageKey}:`, e);
      }
    }
    
    return null;
  }
  
  getManuallySelectedSeatsCount(): number {
    return this.passengers.filter(passenger => 
      passenger.assignedSeatId && passenger.assignedSeatId !== -1
    ).length;
  }
  
  isSeatsManuallySelected(): boolean {
    return localStorage.getItem('isSeatsManuallySelected') === 'true';
  }
  
  calculateTotalPrice(): void {
    // Usa il PriceService per ottenere il prezzo totale corretto
    const breakdown = this.priceService.getPriceBreakdown();
    if (breakdown) {
      this.baseTicketPrice = breakdown.basePrice;
      this.totalExtrasPrice = breakdown.extrasPrice;
      this.totalPrice = breakdown.totalPrice + this.seatSelectionPrice;
      
      console.log('💰 PAYMENT DEBUG - Calcolo prezzo con PriceService:');
      console.log('   - Base price:', this.baseTicketPrice);
      console.log('   - Extras price:', this.totalExtrasPrice);
      console.log('   - Seat selection price:', this.seatSelectionPrice);
      console.log('   - Total price:', this.totalPrice);
    } else {
      // Fallback per compatibilità
      const totalBasePrice = this.baseTicketPrice * this.passengers.length;
      this.totalExtrasPrice = this.passengers.reduce((total, passenger) => {
        return total + this.getPassengerExtrasTotal(passenger);
      }, 0);
      
      // Per i voli con scalo, raddoppia il prezzo degli extra se non gestito dal PriceService
      if (this.isStopoverFlight) {
        this.totalExtrasPrice = this.totalExtrasPrice * 2;
        console.log('💰 PAYMENT DEBUG - Volo con scalo: prezzo extra moltiplicato per 2');
      }
      
      this.totalPrice = totalBasePrice + this.totalExtrasPrice + this.seatSelectionPrice;
      
      console.log('💰 PAYMENT DEBUG - Calcolo prezzo fallback:');
      console.log('   - Base price (total):', totalBasePrice);
      console.log('   - Extras price:', this.totalExtrasPrice);
      console.log('   - Seat selection price:', this.seatSelectionPrice);
      console.log('   - Total price:', this.totalPrice);
      console.log('   - Is stopover flight:', this.isStopoverFlight);
    }
  }
  
  getPassengerExtrasTotal(passenger: Passenger): number {
    if (!passenger.selectedExtras) return 0;
    
    return this.getSelectedExtrasIds(passenger)
      .reduce((total, extraId) => total + this.getExtraPrice(extraId), 0);
  }
  
  getSelectedExtrasIds(passenger: Passenger): number[] {
    if (!passenger.selectedExtras) return [];
    
    return Object.keys(passenger.selectedExtras)
      .filter(extraId => passenger.selectedExtras[extraId])
      .map(extraId => parseInt(extraId, 10));
  }
  
  getExtraPrice(extraId: number): number {
    const airlineExtra = this.airlineExtras.find(e => e.id === extraId);
    if (airlineExtra) return airlineExtra.price;
    
    const airportExtra = this.airportExtras.find(e => e.id === extraId);
    if (airportExtra) return airportExtra.price;
    
    return 0;
  }
  
  getExtraName(extraId: number): string {
    const airlineExtra = this.airlineExtras.find(e => e.id === extraId);
    if (airlineExtra) return airlineExtra.name;
    
    const airportExtra = this.airportExtras.find(e => e.id === extraId);
    if (airportExtra) return airportExtra.name;
    
    return 'Extra non trovato';
  }
  
  formatCardNumber(): void {
    // Rimuove tutti i caratteri non numerici
    let value = this.paymentForm.cardNumber.replace(/\D/g, '');
    
    // Limita a 16 cifre
    value = value.substring(0, 16);
    
    // Aggiunge spazi ogni 4 cifre
    value = value.replace(/(\d{4})(?=\d)/g, '$1 ');
    
    this.paymentForm.cardNumber = value;
  }
  
  formatExpiryDate(): void {
    let value = this.paymentForm.expiryDate.replace(/\D/g, '');
    
    if (value.length >= 2) {
      value = value.substring(0, 2) + '/' + value.substring(2, 4);
    }
    
    this.paymentForm.expiryDate = value;
  }
  
  formatCVV(): void {
    this.paymentForm.cvv = this.paymentForm.cvv.replace(/\D/g, '').substring(0, 3);
  }
  
  validateForm(): boolean {
    // Validazione base del form
    if (!this.paymentForm.cardNumber.replace(/\s/g, '') || this.paymentForm.cardNumber.replace(/\s/g, '').length !== 16) {
      this.error = 'Numero di carta non valido';
      return false;
    }
    
    if (!this.paymentForm.expiryDate || this.paymentForm.expiryDate.length !== 5) {
      this.error = 'Data di scadenza non valida';
      return false;
    }
    
    if (!this.paymentForm.cvv || this.paymentForm.cvv.length !== 3) {
      this.error = 'CVV non valido';
      return false;
    }
    
    if (!this.paymentForm.cardHolderName.trim()) {
      this.error = 'Nome del titolare della carta richiesto';
      return false;
    }
    
    if (!this.paymentForm.billingAddress.street.trim() || 
        !this.paymentForm.billingAddress.city.trim() || 
        !this.paymentForm.billingAddress.postalCode.trim()) {
      this.error = 'Indirizzo di fatturazione incompleto';
      return false;
    }
    
    return true;
  }
  
  testJwtToken(): void {
    console.log('=== TESTING JWT TOKEN ===');
    
    // Test chiamata autenticata
    this.http.get(`${environment.apiUrl}/verify-token`).subscribe({
      next: (response: any) => {
        console.log('JWT Token test SUCCESS:', response);
      },
      error: (error: any) => {
        console.error('JWT Token test FAILED:', error);
        console.error('Error status:', error.status);
        console.error('Error message:', error.message);
      }
    });
  }
  
  processPayment(): void {
    this.error = null;
    
    // Test JWT prima di procedere con il pagamento
    this.testJwtToken();
    
    if (!this.validateForm()) {
      return;
    }
    
    this.loading = true;
    
    // Verifica se si tratta di un volo con scalo
    if (this.isStopoverFlight && this.stopoverData) {
      console.log('✈️ PAYMENT DEBUG - Elaborazione pagamento per volo con scalo');
      this.processStopoverPayment();
    } else {
      console.log('✈️ PAYMENT DEBUG - Elaborazione pagamento per volo singolo');
      this.processSingleFlightPayment();
    }
  }

  private processStopoverPayment(): void {
    // Prepara i dati per il backend per entrambi i voli
    const firstFlightSeatData = this.getStopoverSeatSelection('first');
    const secondFlightSeatData = this.getStopoverSeatSelection('second');
    
    console.log('🔄 STOPOVER PAYMENT DEBUG - Preparando dati per backend:');
    console.log('   - Primo volo ID:', this.stopoverData.firstFlight.id);
    console.log('   - Secondo volo ID:', this.stopoverData.secondFlight.id);
    console.log('   - Primo volo seat data:', firstFlightSeatData);
    console.log('   - Secondo volo seat data:', secondFlightSeatData);
    
    const basePaymentData = {
      passengers: this.passengers.map(passenger => ({
        ...passenger,
        assignedSeatId: passenger.assignedSeatId === -1 ? null : passenger.assignedSeatId,
        // Il backend riceverà informazioni separate per ogni volo
        firstFlightSeatPrice: firstFlightSeatData?.isManuallySelected ? parseFloat(firstFlightSeatData.seatSelectionPrice) : 0.00,
        secondFlightSeatPrice: secondFlightSeatData?.isManuallySelected ? parseFloat(secondFlightSeatData.seatSelectionPrice) : 0.00,
        firstFlightSeatManual: firstFlightSeatData?.isManuallySelected || false,
        secondFlightSeatManual: secondFlightSeatData?.isManuallySelected || false
      })),
      paymentDetails: {
        cardNumber: this.paymentForm.cardNumber.replace(/\s/g, ''),
        cardHolderName: this.paymentForm.cardHolderName,
        totalAmount: this.totalPrice
      },
      billingAddress: this.paymentForm.billingAddress,
      isStopover: true,
      stopoverData: {
        firstFlightId: this.stopoverData.firstFlight.id,
        secondFlightId: this.stopoverData.secondFlight.id
      }
    };
    
    console.log('🎫 STOPOVER PAYMENT DEBUG - Dati pagamento completi:', basePaymentData);
    console.log('API URL:', `${environment.apiUrl}/tickets/purchase-stopover`);
    
    // Chiama l'API specializzata per voli con scalo
    this.http.post(`${environment.apiUrl}/tickets/purchase-stopover`, basePaymentData).subscribe({
      next: (response: any) => {
        this.loading = false;
        this.successMessage = 'Pagamento completato con successo per entrambi i voli!';
        
        // Salva i dati dei biglietti nel localStorage
        localStorage.setItem('purchasedTickets', JSON.stringify(response.tickets));
        localStorage.setItem('totalAmount', response.totalAmount.toString());
        
        // Pulisce i dati temporanei inclusi quelli del PriceService
        this.cleanupAfterPayment();
        
        // Naviga alla pagina del biglietto dopo 2 secondi
        setTimeout(() => {
          this.router.navigate(['/ticket']);
        }, 2000);
      },
      error: (err) => {
        console.error('❌ Errore nel processamento del pagamento stopover:', err);
        
        // Se l'endpoint specializzato non esiste, tenta con l'approccio di biglietti multipli
        if (err.status === 404) {
          console.log('🔄 Endpoint /purchase-stopover non trovato, uso approccio biglietti multipli');
          this.processStopoverAsMultipleTickets();
        } else {
          this.loading = false;
          this.error = 'Errore nel processamento del pagamento per il volo con scalo. Riprova.';
        }
      }
    });
  }

  private processStopoverAsMultipleTickets(): void {
    console.log('🎫 STOPOVER PAYMENT DEBUG - Creazione biglietti multipli per stopover');
    
    const firstFlightSeatData = this.getStopoverSeatSelection('first');
    const secondFlightSeatData = this.getStopoverSeatSelection('second');
    const tickets: any[] = [];
    let completedRequests = 0;
    const totalRequests = 2; // Due voli
    
    console.log('🪑 STOPOVER DEBUG - Primo volo seat data:', firstFlightSeatData);
    console.log('🪑 STOPOVER DEBUG - Secondo volo seat data:', secondFlightSeatData);
    
    const processTicketResponse = (response: any, flightType: string) => {
      console.log(`✅ Biglietto ${flightType} creato:`, response);
      if (response.tickets) {
        tickets.push(...response.tickets);
      }
      
      completedRequests++;
      
      if (completedRequests === totalRequests) {
        this.loading = false;
        this.successMessage = 'Pagamento completato con successo per entrambi i voli!';
        
        // Salva tutti i biglietti nel localStorage
        localStorage.setItem('purchasedTickets', JSON.stringify(tickets));
        localStorage.setItem('totalAmount', this.totalPrice.toString());
        
        // Pulisce i dati temporanei
        this.cleanupAfterPayment();
        
        // Naviga alla pagina del biglietto dopo 2 secondi
        setTimeout(() => {
          this.router.navigate(['/ticket']);
        }, 2000);
      }
    };
    
    const handleError = (err: any, flightType: string) => {
      this.loading = false;
      console.error(`❌ Errore nel processamento del pagamento per ${flightType}:`, err);
      this.error = `Errore nel processamento del pagamento per il ${flightType}. Riprova.`;
    };
    
    // Prepara i dati per il primo volo
    const firstFlightPaymentData = {
      flightId: this.stopoverData.firstFlight.id,
      passengers: this.passengers.map(passenger => ({
        ...passenger,
        assignedSeatId: passenger.assignedSeatId === -1 ? null : passenger.assignedSeatId,
        // Primo volo: usa i dati specifici del primo volo
        seatSelectionPrice: firstFlightSeatData?.isManuallySelected ? parseFloat(firstFlightSeatData.seatSelectionPrice) : 0.00,
        isSeatManuallySelected: firstFlightSeatData?.isManuallySelected || false
      })),
      paymentDetails: {
        cardNumber: this.paymentForm.cardNumber.replace(/\s/g, ''),
        cardHolderName: this.paymentForm.cardHolderName,
        totalAmount: this.totalPrice / 2 // Dividi il costo tra i due voli
      },
      billingAddress: this.paymentForm.billingAddress
    };
    
    // Prepara i dati per il secondo volo
    const secondFlightPaymentData = {
      flightId: this.stopoverData.secondFlight.id,
      passengers: this.passengers.map(passenger => ({
        ...passenger,
        assignedSeatId: passenger.assignedSeatId === -1 ? null : passenger.assignedSeatId,
        // Secondo volo: usa i dati specifici del secondo volo
        seatSelectionPrice: secondFlightSeatData?.isManuallySelected ? parseFloat(secondFlightSeatData.seatSelectionPrice) : 0.00,
        isSeatManuallySelected: secondFlightSeatData?.isManuallySelected || false
      })),
      paymentDetails: {
        cardNumber: this.paymentForm.cardNumber.replace(/\s/g, ''),
        cardHolderName: this.paymentForm.cardHolderName,
        totalAmount: this.totalPrice / 2 // Dividi il costo tra i due voli
      },
      billingAddress: this.paymentForm.billingAddress
    };
    
    console.log('🎫 Creando biglietto per primo volo:', firstFlightPaymentData);
    console.log('🎫 Creando biglietto per secondo volo:', secondFlightPaymentData);
    
    // Esegui entrambe le chiamate
    this.http.post(`${environment.apiUrl}/tickets/purchase`, firstFlightPaymentData).subscribe({
      next: (response: any) => processTicketResponse(response, 'primo volo'),
      error: (err) => handleError(err, 'primo volo')
    });
    
    this.http.post(`${environment.apiUrl}/tickets/purchase`, secondFlightPaymentData).subscribe({
      next: (response: any) => processTicketResponse(response, 'secondo volo'),
      error: (err) => handleError(err, 'secondo volo')
    });
  }

  private processSingleFlightPayment(): void {
    // Codice esistente per volo singolo
    const isSeatsManuallySelected = localStorage.getItem('isSeatsManuallySelected') === 'true';
    
    console.log('✅ PAYMENT DEBUG - Preparando dati per backend:');
    console.log('   - isSeatsManuallySelected da localStorage:', localStorage.getItem('isSeatsManuallySelected'));
    console.log('   - seatSelectionPrice da localStorage:', localStorage.getItem('seatSelectionPrice'));
    console.log('   - isSeatsManuallySelected boolean:', isSeatsManuallySelected);
    
    const paymentData = {
      flightId: this.flightData.flightId,
      passengers: this.passengers.map(passenger => ({
        ...passenger,
        // Se assignedSeatId è -1, significa assegnazione automatica - il backend gestirà
        assignedSeatId: passenger.assignedSeatId === -1 ? null : passenger.assignedSeatId,
        seatSelectionPrice: passenger.assignedSeatId && passenger.assignedSeatId !== -1 ? parseFloat(localStorage.getItem('seatSelectionPrice') || '15.00') : 0.00,
        isSeatManuallySelected: passenger.assignedSeatId && passenger.assignedSeatId !== -1 && isSeatsManuallySelected
      })),
      paymentDetails: {
        cardNumber: this.paymentForm.cardNumber.replace(/\s/g, ''),
        cardHolderName: this.paymentForm.cardHolderName,
        totalAmount: this.totalPrice
      },
      billingAddress: this.paymentForm.billingAddress
    };
    
    console.log('✅ PAYMENT DEBUG - Dati passeggeri mappati:');
    paymentData.passengers.forEach((passenger, index) => {
      const isAutoAssignment = passenger.assignedSeatId === null && !isSeatsManuallySelected;
      console.log(`   Passeggero ${index + 1}:`, {
        nome: `${passenger.firstName} ${passenger.lastName}`,
        ticketClass: passenger.ticketClass,
        assignedSeatId: passenger.assignedSeatId,
        seatSelectionPrice: passenger.seatSelectionPrice,
        isSeatManuallySelected: passenger.isSeatManuallySelected,
        isAutoAssignment: isAutoAssignment
      });
    });
    
    console.log('Payment data:', paymentData);
    console.log('API URL:', `${environment.apiUrl}/tickets/purchase`);
    
    // Chiama l'API per processare il pagamento
    this.http.post(`${environment.apiUrl}/tickets/purchase`, paymentData).subscribe({
      next: (response: any) => {
        this.loading = false;
        this.successMessage = 'Pagamento completato con successo!';
        
        // Salva i dati del biglietto nel localStorage
        localStorage.setItem('purchasedTickets', JSON.stringify(response.tickets));
        localStorage.setItem('totalAmount', response.totalAmount.toString());
        
        // Pulisce i dati temporanei
        this.cleanupAfterPayment();
        
        // Naviga alla pagina del biglietto dopo 2 secondi
        setTimeout(() => {
          this.router.navigate(['/ticket']);
        }, 2000);
      },
      error: (err) => {
        this.loading = false;
        console.error('Errore nel processamento del pagamento:', err);
        this.error = 'Errore nel processamento del pagamento. Riprova.';
      }
    });
  }

  private cleanupAfterPayment(): void {
    // Pulisce i dati temporanei dal localStorage
    localStorage.removeItem('passengers');
    localStorage.removeItem('selectedFlightId');
    localStorage.removeItem('selectedFlightCode');
    localStorage.removeItem('baseTicketPrice');
    localStorage.removeItem('isSeatsManuallySelected');
    localStorage.removeItem('seatSelectionPrice');
    localStorage.removeItem('selectedRandomClass');
    
    // Pulisce i dati specifici per voli con scalo
    localStorage.removeItem('seatSelection_firstFlight');
    localStorage.removeItem('seatSelection_secondFlight');
    
    // Non rimuoviamo airlineExtras e airportExtras perché servono per calcolare i prezzi nel ticket component
    
    // Pulisce i dati del PriceService per i voli con scalo
    this.priceService.clearPriceData();
    
    console.log('🧹 CLEANUP - Tutti i dati temporanei rimossi');
  }
  
  goBack(): void {
    this.router.navigate(['/luggages']);
  }
}
