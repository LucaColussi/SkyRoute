import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, Router, ActivatedRoute } from '@angular/router';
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
    airlineName: '',
    departureCity: '',
    arrivalCity: '',
    departureTime: '',
    arrivalTime: '',
    flightCode: '',
    flightId: 0,
    departureAirportId: 0,
    arrivalAirportId: 0
  };
  
  // Dati per voli con scalo
  isStopover = false;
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
    private route: ActivatedRoute,
    private priceService: PriceService
  ) {}

  ngOnInit(): void {
    // Controlla se si tratta di un volo con scalo
    this.route.queryParams.subscribe(params => {
      this.isStopover = params['isStopover'] === 'true';
      
      if (this.isStopover) {
        this.loadStopoverData();
      } else {
        // Per voli singoli, pulisci i dati di stopover dal localStorage
        // per evitare che il PriceService li rilevi erroneamente
        this.clearStopoverData();
        
        this.loadPassengersFromLocalStorage();
        this.loadFlightData();
        this.loadExtrasData();
        this.handleRandomSeatAssignment();
        this.loadSeatSelectionData();
      }
      
      this.calculateTotalPrice();
    });
  }

  loadStopoverData(): void {
    const stopoverDataString = localStorage.getItem('stopoverBookingData');
    if (stopoverDataString) {
      try {
        this.stopoverData = JSON.parse(stopoverDataString);
        
        // Imposta i dati del volo per la visualizzazione (usando il primo volo come base)
        if (this.stopoverData.firstFlight.flight) {
          const firstFlight = this.stopoverData.firstFlight.flight;
          const secondFlight = this.stopoverData.secondFlight.flight;
          
          this.flightData = {
            airlineName: firstFlight.airline?.name || 'Compagnia Aerea',
            departureCity: firstFlight.departureCity,
            arrivalCity: secondFlight.arrivalCity,
            departureTime: new Date(firstFlight.departureRealTime).toLocaleDateString('it-IT'),
            arrivalTime: new Date(secondFlight.arrivalRealTime).toLocaleDateString('it-IT'),
            flightCode: `${firstFlight.flightCode} + ${secondFlight.flightCode}`,
            flightId: 0, // Non applicabile per voli con scalo
            departureAirportId: 1,
            arrivalAirportId: 2
          };
        }
        
        // Carica i passeggeri dal localStorage (dovrebbero essere già presenti)
        this.loadPassengersFromLocalStorage();
        
        console.log('Stopover data loaded:', this.stopoverData);
      } catch (error) {
        console.error('Errore nel caricamento dei dati del volo con scalo:', error);
        this.error = 'Errore nel caricamento dei dati del volo con scalo';
      }
    } else {
      this.error = 'Dati del volo con scalo non trovati';
    }
  }

  clearStopoverData(): void {
    // Pulisce tutti i dati di stopover dal localStorage per evitare confusione
    // quando si tratta di voli singoli
    localStorage.removeItem('stopoverFlightData'); // Chiave utilizzata dal PriceService
    localStorage.removeItem('stopoverBookingData'); // Chiave utilizzata dal componente payment
    localStorage.removeItem('stopoverData');
    localStorage.removeItem('firstFlightSeats');
    localStorage.removeItem('secondFlightSeats');
    localStorage.removeItem('currentFlightStep');
    
    // IMPORTANTE: Verifica se i dati del volo corrente sono consistenti
    // Se il selectedFlightId nel localStorage è diverso dal volo realmente selezionato,
    // potrebbe essere un residuo di un volo con scalo precedente
    const currentFlightId = localStorage.getItem('selectedFlightId');
    const breakdown = this.priceService.getPriceBreakdown();
    
    if (breakdown && currentFlightId) {
      // Se abbiamo un breakdown del prezzo ma l'ID non corrisponde,
      // significa che c'è stata una contaminazione da voli con scalo
      const selectedFlight = localStorage.getItem('selectedFlight');
      if (selectedFlight) {
        try {
          const flightData = JSON.parse(selectedFlight);
          if (flightData.id && flightData.id.toString() !== currentFlightId) {
            console.log('🔄 PAYMENT DEBUG - Correggendo ID volo inconsistente:', {
              oldId: currentFlightId,
              correctId: flightData.id,
              flightCode: flightData.flightCode
            });
            
            // Ripristina l'ID e il codice corretti
            localStorage.setItem('selectedFlightId', flightData.id.toString());
            localStorage.setItem('selectedFlightCode', flightData.flightCode);
          }
        } catch (error) {
          console.error('Errore nel parsing dei dati del volo selezionato:', error);
        }
      }
    }
    
    console.log('🧹 PAYMENT DEBUG - Dati stopover puliti per volo singolo');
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
    const flightId = localStorage.getItem('selectedFlightId');
    const flightCode = localStorage.getItem('selectedFlightCode');
    const basePrice = localStorage.getItem('baseTicketPrice');
    
    console.log('🔍 PAYMENT DEBUG - loadFlightData() chiamato con:', {
      flightId,
      flightCode,
      basePrice,
      isStopover: this.isStopover
    });
    
    if (flightId) {
      this.flightData.flightId = parseInt(flightId, 10);
      
      // Carica i dettagli completi del volo dall'API per avere dati aggiornati
      this.http.get<any>(`${environment.apiUrl}/public/flights/id/${parseInt(flightId)}`).subscribe({
        next: (flight) => {
          console.log('🔍 PAYMENT DEBUG - Dettagli volo caricati dall\'API:', flight);
          
          this.flightData = {
            airlineName: flight.airline?.name || 'Compagnia Aerea',
            departureCity: flight.departureCity || '',
            arrivalCity: flight.arrivalCity || '',
            departureTime: flight.departureRealTime ? new Date(flight.departureRealTime).toLocaleString('it-IT') : '',
            arrivalTime: flight.arrivalRealTime ? new Date(flight.arrivalRealTime).toLocaleString('it-IT') : '',
            flightCode: flight.flightCode || flightCode || '',
            flightId: flight.id || parseInt(flightId),
            departureAirportId: flight.departureAirportId || 0,
            arrivalAirportId: flight.arrivalAirportId || 0
          };
          
          console.log('✅ PAYMENT DEBUG - flightData aggiornato:', this.flightData);
        },
        error: (err) => {
          console.error('Errore nel caricamento dei dettagli del volo:', err);
          // Fallback con i dati dal localStorage
          if (flightCode) {
            this.flightData.flightCode = flightCode;
          }
        }
      });
    }
    
    if (flightCode) {
      this.flightData.flightCode = flightCode;
    }
    
    if (basePrice) {
      this.baseTicketPrice = parseFloat(basePrice);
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
    const isSeatsManuallySelected = localStorage.getItem('isSeatsManuallySelected') === 'true';
    const seatSelectionPriceStr = localStorage.getItem('seatSelectionPrice');
    
    if (isSeatsManuallySelected && seatSelectionPriceStr) {
      this.seatSelectionPrice = parseFloat(seatSelectionPriceStr) * this.getManuallySelectedSeatsCount();
    } else {
      this.seatSelectionPrice = 0;
    }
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
    if (this.isStopover && this.stopoverData) {
      // Calcolo per voli con scalo
      const firstFlight = this.stopoverData.firstFlight;
      const secondFlight = this.stopoverData.secondFlight;
      
      // Calcola il prezzo base per ogni volo in base alla classe selezionata
      const firstFlightPrice = this.getFlightPriceByClass(firstFlight.flight, firstFlight.autoClass);
      const secondFlightPrice = this.getFlightPriceByClass(secondFlight.flight, secondFlight.autoClass);
      
      const totalFlightPrice = (firstFlightPrice + secondFlightPrice) * this.passengers.length;
      
      // Usa i prezzi degli extra già calcolati dal stopover-booking component
      const firstFlightExtrasPrice = firstFlight.extrasTotal || 0;
      const secondFlightExtrasPrice = secondFlight.extrasTotal || 0;
      
      this.totalExtrasPrice = (firstFlightExtrasPrice + secondFlightExtrasPrice) * this.passengers.length;
      
      // Calcola il prezzo della selezione posti per voli con scalo
      this.seatSelectionPrice = this.calculateStopoverSeatSelectionPrice();
      
      this.totalPrice = totalFlightPrice + this.totalExtrasPrice + this.seatSelectionPrice;
      
      console.log('Stopover price calculation:', {
        firstFlightPrice,
        secondFlightPrice,
        firstFlightClass: firstFlight.autoClass,
        secondFlightClass: secondFlight.autoClass,
        firstFlightSeatSelection: firstFlight.seatSelection,
        secondFlightSeatSelection: secondFlight.seatSelection,
        firstFlightSelectedSeat: firstFlight.selectedSeat,
        secondFlightSelectedSeat: secondFlight.selectedSeat,
        firstFlightExtrasPrice,
        secondFlightExtrasPrice,
        firstFlightExtrasData: firstFlight.selectedExtras,
        secondFlightExtrasData: secondFlight.selectedExtras,
        firstFlightExtrasTotal: firstFlight.extrasTotal,
        secondFlightExtrasTotal: secondFlight.extrasTotal,
        totalFlightPrice,
        totalExtrasPrice: this.totalExtrasPrice,
        seatSelectionPrice: this.seatSelectionPrice,
        totalPrice: this.totalPrice,
        passengerCount: this.passengers.length
      });
    } else {
      // Calcolo per voli singoli (logica esistente)
      // Usa il PriceService per ottenere il prezzo totale corretto
      const breakdown = this.priceService.getPriceBreakdown();
      if (breakdown) {
        this.baseTicketPrice = breakdown.basePrice;
        this.totalExtrasPrice = breakdown.extrasPrice;
        this.totalPrice = breakdown.totalPrice + this.seatSelectionPrice;
      } else {
        // Fallback per compatibilità
        const totalBasePrice = this.baseTicketPrice * this.passengers.length;
        this.totalExtrasPrice = this.passengers.reduce((total, passenger) => {
          return total + this.getPassengerExtrasTotal(passenger);
        }, 0);
        this.totalPrice = totalBasePrice + this.totalExtrasPrice + this.seatSelectionPrice;
      }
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

    // Gestione separata per voli con scalo
    if (this.isStopover && this.stopoverData) {
      this.processStopoverPayment();
      return;
    }
    
    // Prepara i dati per il backend (logica esistente per volo singolo)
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
    
    // Debug: stampa i dati dei passeggeri per verificare assignedSeatId
    console.log('=== PAYMENT DEBUG ===');
    console.log('Passengers data being sent:', this.passengers);
    console.log('=== DETAILED PASSENGER TYPE DEBUG ===');
    this.passengers.forEach((passenger, index) => {
      console.log(`Passenger ${index}:`, {
        name: `${passenger.firstName} ${passenger.lastName}`,
        passengerType: passenger.type,
        ticketClass: passenger.ticketClass,
        ticketClassType: typeof passenger.ticketClass,
        assignedSeatId: passenger.assignedSeatId,
        selectedExtras: passenger.selectedExtras,
        fullObject: passenger
      });
      console.log(`  - Passenger Type: '${passenger.type}'`);
      console.log(`  - Ticket Class: '${passenger.ticketClass}'`);
      console.log(`  - Ticket Class exists: ${passenger.hasOwnProperty('ticketClass')}`);
      console.log(`  - All passenger keys:`, Object.keys(passenger));
    });
    
    // Debug: controlla il token nel localStorage
    const currentUserStr = localStorage.getItem('currentUser');
    console.log('=== PAYMENT DEBUG ===');
    console.log('Current user in localStorage:', currentUserStr);
    if (currentUserStr) {
      try {
        const currentUser = JSON.parse(currentUserStr);
        console.log('Parsed user:', currentUser);
        console.log('Token exists:', !!currentUser.access_token);
        console.log('Token preview:', currentUser.access_token ? currentUser.access_token.substring(0, 50) + '...' : 'NO TOKEN');
      } catch (e) {
        console.error('Errore nel parsing del currentUser:', e);
      }
    } else {
      console.error('NO currentUser in localStorage');
    }
    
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
        localStorage.removeItem('passengers');
        localStorage.removeItem('selectedFlightId');
        localStorage.removeItem('selectedFlightCode');
        localStorage.removeItem('baseTicketPrice');
        localStorage.removeItem('stopoverBookingData'); // Rimuove i dati del volo con scalo
        localStorage.removeItem('stopoverFlightData'); // Rimuove i dati del PriceService
        localStorage.removeItem('isSeatsManuallySelected');
        localStorage.removeItem('seatSelectionPrice');
        localStorage.removeItem('selectedRandomClass');
        // Non rimuoviamo airlineExtras e airportExtras perché servono per calcolare i prezzi nel ticket component
        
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
  
  goBack(): void {
    if (this.isStopover) {
      // Per i voli con scalo, torna alla selezione degli extra del secondo volo
      this.router.navigate(['/stopover-booking'], { 
        queryParams: {
          firstFlightId: this.stopoverData?.firstFlight.id,
          secondFlightId: this.stopoverData?.secondFlight.id,
          isStopover: 'true'
        }
      });
    }
  }

  private processStopoverPayment(): void {
    console.log('Processing stopover payment...');
    
    // Per i voli con scalo, creiamo due ordini separati
    const firstFlightPayment = this.createStopoverPaymentData(
      parseInt(this.stopoverData.firstFlight.id),
      this.stopoverData.firstFlight.selectedExtras,
      this.stopoverData.firstFlight.autoClass
    );

    const secondFlightPayment = this.createStopoverPaymentData(
      parseInt(this.stopoverData.secondFlight.id),
      this.stopoverData.secondFlight.selectedExtras,
      this.stopoverData.secondFlight.autoClass
    );

    console.log('First flight payment data:', firstFlightPayment);
    console.log('Second flight payment data:', secondFlightPayment);

    // Processa entrambi i pagamenti in sequenza
    this.http.post(`${environment.apiUrl}/tickets/purchase`, firstFlightPayment).subscribe({
      next: (firstResponse: any) => {
        console.log('First flight payment successful:', firstResponse);
        
        // Processa il secondo volo
        this.http.post(`${environment.apiUrl}/tickets/purchase`, secondFlightPayment).subscribe({
          next: (secondResponse: any) => {
            console.log('Second flight payment successful:', secondResponse);
            
            this.loading = false;
            this.successMessage = 'Pagamento completato con successo per entrambi i voli!';
            
            // Combina i biglietti di entrambi i voli
            const allTickets = [
              ...(firstResponse.tickets || []),
              ...(secondResponse.tickets || [])
            ];
            
            const totalAmount = (firstResponse.totalAmount || 0) + (secondResponse.totalAmount || 0);
            
            // Salva i dati combinati nel localStorage
            localStorage.setItem('purchasedTickets', JSON.stringify(allTickets));
            localStorage.setItem('totalAmount', totalAmount.toString());
            localStorage.setItem('isStopoverTicket', 'true');
            
            // Pulisce i dati temporanei
            this.cleanupAfterPayment();
            
            // Naviga alla pagina del biglietto dopo 2 secondi
            setTimeout(() => {
              this.router.navigate(['/ticket']);
            }, 2000);
          },
          error: (err) => {
            this.loading = false;
            console.error('Errore nel pagamento del secondo volo:', err);
            this.error = 'Errore nel pagamento del secondo volo. Il primo volo è stato acquistato correttamente.';
          }
        });
      },
      error: (err) => {
        this.loading = false;
        console.error('Errore nel pagamento del primo volo:', err);
        this.error = 'Errore nel processamento del pagamento. Riprova.';
      }
    });
  }

  private createStopoverPaymentData(flightId: number, selectedExtras: number[], ticketClass: string): any {
    // Crea gli extra selezionati nel formato richiesto dal backend
    const extrasForPassengers = this.passengers.map(passenger => {
      const passengerExtras: { [key: string]: boolean } = {};
      selectedExtras.forEach(extraId => {
        passengerExtras[extraId.toString()] = true;
      });
      return passengerExtras;
    });

    // Calcola il prezzo per questo specifico volo
    const flight = flightId === parseInt(this.stopoverData.firstFlight.id) 
      ? this.stopoverData.firstFlight.flight 
      : this.stopoverData.secondFlight.flight;
    
    const flightData = flightId === parseInt(this.stopoverData.firstFlight.id) 
      ? this.stopoverData.firstFlight 
      : this.stopoverData.secondFlight;
    
    const flightPrice = this.getFlightPriceByClass(flight, ticketClass);
    const extrasPrice = selectedExtras.reduce((total: number, extraId: number) => {
      return total + this.getExtraPrice(extraId);
    }, 0);
    
    // Calcola il prezzo della selezione posti per questo volo
    const seatSelectionPrice = (flightData.seatSelection === 'manual' && flightData.selectedSeat) ? 15.00 : 0;
    
    const singleFlightTotal = (flightPrice + extrasPrice + seatSelectionPrice) * this.passengers.length;

    const paymentData = {
      flightId: flightId,
      passengers: this.passengers.map((passenger, index) => ({
        index: passenger.index,
        firstName: passenger.firstName,
        lastName: passenger.lastName,
        type: passenger.type,
        ticketClass: this.capitalizeFirstLetter(ticketClass),
        salutation: passenger.salutation,
        assignedSeatId: (flightData.seatSelection === 'manual' && flightData.selectedSeat) ? null : null, // Gestito dal backend
        selectedExtras: extrasForPassengers[index] || {},
        isSeatManuallySelected: flightData.seatSelection === 'manual' && flightData.selectedSeat,
        seatSelectionPrice: seatSelectionPrice
      })),
      paymentDetails: {
        cardNumber: this.paymentForm.cardNumber.replace(/\s/g, ''),
        cardHolderName: this.paymentForm.cardHolderName,
        totalAmount: singleFlightTotal // Prezzo corretto per questo singolo volo incluso il posto
      },
      billingAddress: this.paymentForm.billingAddress
    };

    console.log(`Payment data for flight ${flightId}:`, {
      flightPrice,
      extrasPrice,
      seatSelectionPrice,
      seatSelection: flightData.seatSelection,
      selectedSeat: flightData.selectedSeat,
      singleFlightTotal,
      passengerCount: this.passengers.length
    });

    return paymentData;
  }

  private cleanupAfterPayment(): void {
    // Pulisce i dati dello stopover dal localStorage
    localStorage.removeItem('stopoverData');
    localStorage.removeItem('stopoverFlightData'); // Chiave del PriceService
    localStorage.removeItem('stopoverBookingData'); // Chiave del componente payment
    localStorage.removeItem('firstFlightSeats');
    localStorage.removeItem('secondFlightSeats');
    localStorage.removeItem('isSeatsManuallySelected');
    localStorage.removeItem('currentFlightStep');
  }

  private getFlightPriceByClass(flight: any, ticketClass: string): number {
    if (!flight) return 0;
    
    switch (ticketClass?.toLowerCase()) {
      case 'economy':
        return flight.economyPrice || 0;
      case 'business':
        return flight.businessPrice || 0;
      case 'first':
      case 'firstclass':
        return flight.firstClassPrice || 0;
      default:
        return flight.economyPrice || 0;
    }
  }

  // Metodi per ottenere prezzi dettagliati per voli con scalo
  getFirstFlightPrice(): number {
    if (this.isStopover && this.stopoverData && this.stopoverData.firstFlight) {
      return this.getFlightPriceByClass(this.stopoverData.firstFlight.flight, this.stopoverData.firstFlight.autoClass);
    }
    return 0;
  }

  getSecondFlightPrice(): number {
    if (this.isStopover && this.stopoverData && this.stopoverData.secondFlight) {
      return this.getFlightPriceByClass(this.stopoverData.secondFlight.flight, this.stopoverData.secondFlight.autoClass);
    }
    return 0;
  }

  getFirstFlightExtrasPrice(): number {
    if (this.isStopover && this.stopoverData && this.stopoverData.firstFlight) {
      return this.stopoverData.firstFlight.extrasTotal || 0;
    }
    return 0;
  }

  getSecondFlightExtrasPrice(): number {
    if (this.isStopover && this.stopoverData && this.stopoverData.secondFlight) {
      return this.stopoverData.secondFlight.extrasTotal || 0;
    }
    return 0;
  }

  getTotalFlightPrice(): number {
    if (this.isStopover) {
      return (this.getFirstFlightPrice() + this.getSecondFlightPrice()) * this.passengers.length;
    } else {
      return this.baseTicketPrice * this.passengers.length;
    }
  }

  // Metodo per calcolare il prezzo della selezione posti per voli con scalo
  calculateStopoverSeatSelectionPrice(): number {
    if (!this.isStopover || !this.stopoverData) {
      return 0;
    }

    const firstFlight = this.stopoverData.firstFlight;
    const secondFlight = this.stopoverData.secondFlight;
    let totalSeatPrice = 0;

    // Prezzo standard per la selezione manuale dei posti (come nei voli singoli)
    const seatSelectionPrice = 15.00;

    // Primo volo
    if (firstFlight.seatSelection === 'manual' && firstFlight.selectedSeat) {
      totalSeatPrice += seatSelectionPrice;
    }

    // Secondo volo
    if (secondFlight.seatSelection === 'manual' && secondFlight.selectedSeat) {
      totalSeatPrice += seatSelectionPrice;
    }

    // Moltiplica per il numero di passeggeri
    return totalSeatPrice * this.passengers.length;
  }

  // Metodo per verificare se almeno un volo ha selezione manuale
  hasManualSeatSelection(): boolean {
    if (!this.isStopover || !this.stopoverData) {
      return this.isSeatsManuallySelected();
    }

    const firstFlight = this.stopoverData.firstFlight;
    const secondFlight = this.stopoverData.secondFlight;

    return (firstFlight.seatSelection === 'manual' && firstFlight.selectedSeat) ||
           (secondFlight.seatSelection === 'manual' && secondFlight.selectedSeat);
  }

  // Metodo per ottenere informazioni dettagliate sulla selezione posti per voli con scalo
  getStopoverSeatSelectionInfo(): string {
    if (!this.isStopover || !this.stopoverData) {
      return '';
    }

    const firstFlight = this.stopoverData.firstFlight;
    const secondFlight = this.stopoverData.secondFlight;
    const manualSeats = [];

    if (firstFlight.seatSelection === 'manual' && firstFlight.selectedSeat) {
      manualSeats.push(`Primo volo: ${firstFlight.selectedSeat}`);
    }

    if (secondFlight.seatSelection === 'manual' && secondFlight.selectedSeat) {
      manualSeats.push(`Secondo volo: ${secondFlight.selectedSeat}`);
    }

    if (manualSeats.length > 0) {
      return `Posti selezionati manualmente (${manualSeats.join(', ')})`;
    }

    return 'Assegnazione automatica';
  }
}
