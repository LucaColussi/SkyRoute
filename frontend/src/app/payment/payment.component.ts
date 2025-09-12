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
      // Calcolo per voli con scalo (supporto per selezioni per passeggero)
      const firstFlight = this.stopoverData.firstFlight;
      const secondFlight = this.stopoverData.secondFlight;

      if (Array.isArray(this.stopoverData.passengers) && this.stopoverData.passengers.length > 0) {
        // Calcolo per-passenger
        let flightsTotal = 0;
        let extrasTotal = 0;
        const seatFeeTotal = this.calculateStopoverSeatSelectionPrice();

        for (const ps of this.stopoverData.passengers) {
          const firstClass = ps.firstFlight?.ticketClass || firstFlight.autoClass;
          const secondClass = ps.secondFlight?.ticketClass || secondFlight.autoClass;
          flightsTotal += this.getFlightPriceByClass(firstFlight.flight, firstClass);
          flightsTotal += this.getFlightPriceByClass(secondFlight.flight, secondClass);

          const pFirstExtras = ps.firstFlight?.extrasTotal || 0;
          const pSecondExtras = ps.secondFlight?.extrasTotal || 0;
          extrasTotal += (pFirstExtras + pSecondExtras);
        }

        this.totalExtrasPrice = extrasTotal;
        this.seatSelectionPrice = seatFeeTotal;
        this.totalPrice = flightsTotal + this.totalExtrasPrice + this.seatSelectionPrice;

        console.log('Stopover price calculation (per passenger):', {
          flightsTotal,
          extrasTotal: this.totalExtrasPrice,
          seatFeeTotal: this.seatSelectionPrice,
          totalPrice: this.totalPrice,
          passengers: this.stopoverData.passengers
        });
      } else {
        // Compatibilità: calcolo aggregato precedente
        const firstFlightPrice = this.getFlightPriceByClass(firstFlight.flight, firstFlight.autoClass);
        const secondFlightPrice = this.getFlightPriceByClass(secondFlight.flight, secondFlight.autoClass);
        const totalFlightPrice = (firstFlightPrice + secondFlightPrice) * this.passengers.length;
        const firstFlightExtrasPrice = firstFlight.extrasTotal || 0;
        const secondFlightExtrasPrice = secondFlight.extrasTotal || 0;
        this.totalExtrasPrice = (firstFlightExtrasPrice + secondFlightExtrasPrice) * this.passengers.length;
        this.seatSelectionPrice = this.calculateStopoverSeatSelectionPrice();
        this.totalPrice = totalFlightPrice + this.totalExtrasPrice + this.seatSelectionPrice;
      }
    } else {
      // Calcolo per voli singoli (logica esistente)
      // Usa il PriceService per ottenere il prezzo totale corretto
      const breakdown = this.priceService.getPriceBreakdown();
      if (breakdown) {
        this.baseTicketPrice = breakdown.basePrice;
        this.totalExtrasPrice = breakdown.extrasPrice;
        // breakdown.totalPrice include già base + seats + extras
        // NON aggiungere di nuovo this.seatSelectionPrice per evitare doppio conteggio
        this.totalPrice = breakdown.totalPrice;
      } else {
        // Fallback per compatibilità
        const totalBasePrice = this.baseTicketPrice * this.passengers.length;
        this.totalExtrasPrice = this.passengers.reduce((total, passenger) => {
          return total + this.getPassengerExtrasTotal(passenger);
        }, 0);
  // In fallback potremmo avere seatSelectionPrice separata (se impostata manualmente altrove)
  this.totalPrice = totalBasePrice + this.totalExtrasPrice + this.seatSelectionPrice;
      }
    }
  }
  
  getPassengerExtrasTotal(passenger: Passenger): number {
    // Per i voli con scalo, usa i dati già calcolati
    if (this.isStopover && this.stopoverData && Array.isArray(this.stopoverData.passengers)) {
      const arrayIndex = passenger.index - 1;
      const stopoverPassenger = this.stopoverData.passengers[arrayIndex];
      
      if (stopoverPassenger) {
        const firstExtras = stopoverPassenger.firstFlight?.extrasTotal || 0;
        const secondExtras = stopoverPassenger.secondFlight?.extrasTotal || 0;
        return firstExtras + secondExtras;
      }
    }
    
    // Per voli singoli o fallback
    if (!passenger.selectedExtras) return 0;
    
    return this.getSelectedExtrasIds(passenger)
      .reduce((total, extraId) => total + this.getExtraPrice(extraId), 0);
  }

  // Metodo per calcolare il prezzo base per singolo passeggero (voli soltanto)
  getPassengerBasePrice(passenger: Passenger): number {
    if (this.isStopover && this.stopoverData) {
      // Per voli con scalo: somma dei due voli per questo passeggero specifico
      let flightPrice = 0;
      
      if (Array.isArray(this.stopoverData.passengers) && this.stopoverData.passengers.length > 0) {
        // Correzione: passenger.index parte da 1, ma array parte da 0
        const arrayIndex = passenger.index - 1;
        const stopoverPassenger = this.stopoverData.passengers[arrayIndex];
        
        if (stopoverPassenger) {
          const firstClass = stopoverPassenger.firstFlight?.ticketClass || this.stopoverData.firstFlight.autoClass;
          const secondClass = stopoverPassenger.secondFlight?.ticketClass || this.stopoverData.secondFlight.autoClass;
          
          const firstPrice = this.getFlightPriceByClass(this.stopoverData.firstFlight.flight, firstClass);
          const secondPrice = this.getFlightPriceByClass(this.stopoverData.secondFlight.flight, secondClass);
          
          flightPrice = firstPrice + secondPrice;
        } else {
          // Fallback: usa le classi automatiche
          flightPrice = this.getFirstFlightPrice() + this.getSecondFlightPrice();
        }
      } else {
        // Compatibilità: usa le classi automatiche
        flightPrice = this.getFirstFlightPrice() + this.getSecondFlightPrice();
      }
      
      return flightPrice;
    } else {
      // Per voli singoli
      return this.baseTicketPrice;
    }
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
        seatSelectionPrice: passenger.assignedSeatId && passenger.assignedSeatId !== -1 ? parseFloat(localStorage.getItem('seatSelectionPrice') || '0.00') : 0.00,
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
        
        // Naviga immediatamente alla pagina profilo utente
        this.router.navigate(['/user-page']);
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
    console.log('Processing unified stopover payment...');
    const payload = this.createUnifiedStopoverPaymentData();
    console.log('Unified stopover payment payload:', payload);
    this.http.post(`${environment.apiUrl}/tickets/purchase-stopover`, payload).subscribe({
      next: (response: any) => {
        this.loading = false;
        this.successMessage = 'Pagamento con scalo completato con successo!';
        localStorage.setItem('purchasedTickets', JSON.stringify(response.tickets || []));
        localStorage.setItem('totalAmount', (response.totalAmount || this.totalPrice).toString());
        localStorage.setItem('isStopoverTicket', 'true');
        this.cleanupAfterPayment();
        this.router.navigate(['/user-page']);
      },
      error: (err) => {
        this.loading = false;
        console.error('Errore nel pagamento con scalo:', err);
        this.error = err?.error?.error || 'Errore nel pagamento con scalo. Riprova.';
      }
    });
  }

  private createUnifiedStopoverPaymentData() {
  const manualSeatUnitPrice = this.getSeatSelectionUnitPrice();
    const first = this.stopoverData.firstFlight;
    const second = this.stopoverData.secondFlight;
    const firstSeatMap: Record<string, number> = first.seatMap || {};
    const secondSeatMap: Record<string, number> = second.seatMap || {};

    const passengersPayload = this.passengers.map((p) => {
      // Match per-passenger data se presente
      const ps = (this.stopoverData.passengers || []).find((x: any) => x.passengerId === p.index);
      const pf1 = ps?.firstFlight || {};
      const pf2 = ps?.secondFlight || {};

      // Determina ticket class e posto per primo volo
      const firstSeatCode: string | undefined = (pf1.seatSelection === 'manual' && pf1.selectedSeat) ? pf1.selectedSeat : undefined;
      const firstAssignedSeatId = firstSeatCode ? (firstSeatMap[firstSeatCode] ?? null) : -1;
      const firstExtrasIds: number[] = Array.isArray(pf1.selectedExtras) ? pf1.selectedExtras : [];

      // Determina ticket class e posto per secondo volo
      const secondSeatCode: string | undefined = (pf2.seatSelection === 'manual' && pf2.selectedSeat) ? pf2.selectedSeat : undefined;
      const secondAssignedSeatId = secondSeatCode ? (secondSeatMap[secondSeatCode] ?? null) : -1;
      const secondExtrasIds: number[] = Array.isArray(pf2.selectedExtras) ? pf2.selectedExtras : [];

      return {
        firstName: p.firstName,
        lastName: p.lastName,
        firstFlight: {
          ticketClass: pf1.ticketClass || first.autoClass || 'economy',
          assignedSeatId: firstAssignedSeatId === null ? null : firstAssignedSeatId,
          isSeatManuallySelected: !!firstSeatCode,
          seatSelectionPrice: firstSeatCode ? manualSeatUnitPrice : 0.0,
          selectedExtras: firstExtrasIds
        },
        secondFlight: {
          ticketClass: pf2.ticketClass || second.autoClass || 'economy',
          assignedSeatId: secondAssignedSeatId === null ? null : secondAssignedSeatId,
          isSeatManuallySelected: !!secondSeatCode,
          seatSelectionPrice: secondSeatCode ? manualSeatUnitPrice : 0.0,
          selectedExtras: secondExtrasIds
        }
      };
    });

    return {
      passengers: passengersPayload,
      paymentDetails: {
        cardNumber: this.paymentForm.cardNumber.replace(/\s/g, ''),
        cardHolderName: this.paymentForm.cardHolderName,
        totalAmount: this.totalPrice
      },
      stopoverData: {
        firstFlightId: parseInt(first.id),
        secondFlightId: parseInt(second.id)
      },
      billingAddress: this.paymentForm.billingAddress
    };
  }

  private createStopoverPaymentDataByFlight(which: 'first' | 'second') {
    const isFirst = which === 'first';
    const flightInfo = isFirst ? this.stopoverData.firstFlight : this.stopoverData.secondFlight;
    const otherFlightInfo = isFirst ? this.stopoverData.secondFlight : this.stopoverData.firstFlight;
  const manualSeatUnitPrice = this.getSeatSelectionUnitPrice();

    const flightId = parseInt(flightInfo.id);
    const flight = flightInfo.flight;
    const seatMap: Record<string, number> = flightInfo.seatMap || {};

    // Calcola totalAmount per questo volo sommando per passeggero
    let flightsTotal = 0;
    let extrasTotal = 0;
    let seatFeesTotal = 0;

    const passengersPayload = this.passengers.map((p) => {
      // Trova i dati per-passenger dal booking stopover
      const ps = (this.stopoverData.passengers || []).find((x: any) => x.passengerId === p.index);
      const perFlight = isFirst ? ps?.firstFlight : ps?.secondFlight;

      const ticketClass = this.capitalizeFirstLetter(perFlight?.ticketClass || flightInfo.autoClass || 'economy');
      const selectedSeatCode: string | undefined = (perFlight?.seatSelection === 'manual' && perFlight?.selectedSeat) ? perFlight.selectedSeat : undefined;
      const assignedSeatId = selectedSeatCode ? (seatMap[selectedSeatCode] ?? null) : -1; // -1 => auto
      const isSeatManuallySelected = !!selectedSeatCode;
  const seatSelectionPrice = isSeatManuallySelected ? manualSeatUnitPrice : 0.0;

      const selectedExtrasIds: number[] = Array.isArray(perFlight?.selectedExtras) ? perFlight.selectedExtras : [];
      const selectedExtrasMap: Record<string, boolean> = {};
      selectedExtrasIds.forEach(id => selectedExtrasMap[id.toString()] = true);

      // Accumuli per totalAmount
      flightsTotal += this.getFlightPriceByClass(flight, ticketClass);
      extrasTotal += selectedExtrasIds.reduce((tot, id) => tot + this.getExtraPrice(id), 0);
      seatFeesTotal += seatSelectionPrice;

      return {
        index: p.index,
        firstName: p.firstName,
        lastName: p.lastName,
        type: p.type,
        ticketClass,
        salutation: p.salutation,
        assignedSeatId: assignedSeatId === null ? null : assignedSeatId, // null o numero; -1 indica auto
        selectedExtras: selectedExtrasMap,
        isSeatManuallySelected,
        seatSelectionPrice
      };
    });

    const paymentData = {
      flightId,
      passengers: passengersPayload,
      paymentDetails: {
        cardNumber: this.paymentForm.cardNumber.replace(/\s/g, ''),
        cardHolderName: this.paymentForm.cardHolderName,
        totalAmount: flightsTotal + extrasTotal + seatFeesTotal
      },
      billingAddress: this.paymentForm.billingAddress
    };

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
    const getUnitPrice = (step: 'first' | 'second'): number => {
      const key = step === 'first' ? 'seatSelection_firstFlight' : 'seatSelection_secondFlight';
      try {
        const raw = localStorage.getItem(key);
        if (!raw) return 0;
        const parsed = JSON.parse(raw);
        const v = parseFloat(parsed.seatSelectionPrice);
        return isNaN(v) ? 0 : v;
      } catch { return 0; }
    };

    const firstUnit = getUnitPrice('first');
    const secondUnit = getUnitPrice('second');

    if (Array.isArray(this.stopoverData.passengers) && this.stopoverData.passengers.length > 0) {
      let total = 0;
      for (const ps of this.stopoverData.passengers) {
        if (ps.firstFlight?.seatSelection === 'manual' && ps.firstFlight?.selectedSeat) total += firstUnit;
        if (ps.secondFlight?.seatSelection === 'manual' && ps.secondFlight?.selectedSeat) total += secondUnit;
      }
      return total;
    }

    // Fallback aggregato: se non abbiamo struttura per-passenger, consideriamo un solo costo per volo manuale
    const ff = this.stopoverData.firstFlight;
    const sf = this.stopoverData.secondFlight;
    let agg = 0;
    if (ff.seatSelection === 'manual' && ff.selectedSeat) agg += firstUnit * this.passengers.length;
    if (sf.seatSelection === 'manual' && sf.selectedSeat) agg += secondUnit * this.passengers.length;
    return agg;
  }

  // Metodo per verificare se almeno un volo ha selezione manuale
  hasManualSeatSelection(): boolean {
    if (!this.isStopover || !this.stopoverData) {
      return this.isSeatsManuallySelected();
    }
    if (Array.isArray(this.stopoverData.passengers) && this.stopoverData.passengers.length > 0) {
      return this.stopoverData.passengers.some((ps: any) =>
        (ps.firstFlight?.seatSelection === 'manual' && ps.firstFlight?.selectedSeat) ||
        (ps.secondFlight?.seatSelection === 'manual' && ps.secondFlight?.selectedSeat)
      );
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
    if (Array.isArray(this.stopoverData.passengers) && this.stopoverData.passengers.length > 0) {
      let firstCount = 0;
      let secondCount = 0;
      for (const ps of this.stopoverData.passengers) {
        if (ps.firstFlight?.seatSelection === 'manual' && ps.firstFlight?.selectedSeat) firstCount++;
        if (ps.secondFlight?.seatSelection === 'manual' && ps.secondFlight?.selectedSeat) secondCount++;
      }
      if (firstCount + secondCount > 0) {
        return `Posti manuali - Primo: ${firstCount}, Secondo: ${secondCount}`;
      }
      return 'Assegnazione automatica';
    }
    const firstFlight = this.stopoverData.firstFlight;
    const secondFlight = this.stopoverData.secondFlight;
    const manualSeats = [] as string[];
    if (firstFlight.seatSelection === 'manual' && firstFlight.selectedSeat) manualSeats.push(`Primo volo: ${firstFlight.selectedSeat}`);
    if (secondFlight.seatSelection === 'manual' && secondFlight.selectedSeat) manualSeats.push(`Secondo volo: ${secondFlight.selectedSeat}`);
    return manualSeats.length > 0 ? `Posti selezionati manualmente (${manualSeats.join(', ')})` : 'Assegnazione automatica';
  }

  // Metodi per ottenere il totale per tutti i passeggeri nei voli con scalo
  getFirstFlightTotalPrice(): number {
    if (!this.isStopover || !this.stopoverData) {
      return 0;
    }
    
    if (Array.isArray(this.stopoverData.passengers) && this.stopoverData.passengers.length > 0) {
      // Logica per-passenger: somma i prezzi di tutti i passeggeri
      let total = 0;
      for (let i = 0; i < this.stopoverData.passengers.length; i++) {
        const ps = this.stopoverData.passengers[i];
        const firstClass = ps.firstFlight?.ticketClass || this.stopoverData.firstFlight.autoClass;
        total += this.getFlightPriceByClass(this.stopoverData.firstFlight.flight, firstClass);
      }
      return total;
    } else {
      // Compatibilità: calcolo aggregato precedente
      return this.getFirstFlightPrice() * this.passengers.length;
    }
  }

  getSecondFlightTotalPrice(): number {
    if (!this.isStopover || !this.stopoverData) {
      return 0;
    }
    
    if (Array.isArray(this.stopoverData.passengers) && this.stopoverData.passengers.length > 0) {
      // Logica per-passenger: somma i prezzi di tutti i passeggeri
      let total = 0;
      for (let i = 0; i < this.stopoverData.passengers.length; i++) {
        const ps = this.stopoverData.passengers[i];
        const secondClass = ps.secondFlight?.ticketClass || this.stopoverData.secondFlight.autoClass;
        total += this.getFlightPriceByClass(this.stopoverData.secondFlight.flight, secondClass);
      }
      return total;
    } else {
      // Compatibilità: calcolo aggregato precedente
      return this.getSecondFlightPrice() * this.passengers.length;
    }
  }

  getFirstFlightTotalExtrasPrice(): number {
    if (!this.isStopover || !this.stopoverData) {
      return 0;
    }
    
    if (Array.isArray(this.stopoverData.passengers) && this.stopoverData.passengers.length > 0) {
      // Logica per-passenger: somma gli extra di tutti i passeggeri
      let total = 0;
      for (let i = 0; i < this.stopoverData.passengers.length; i++) {
        const ps = this.stopoverData.passengers[i];
        total += ps.firstFlight?.extrasTotal || 0;
      }
      return total;
    } else {
      // Compatibilità: calcolo aggregato precedente
      return this.getFirstFlightExtrasPrice() * this.passengers.length;
    }
  }

  getSecondFlightTotalExtrasPrice(): number {
    if (!this.isStopover || !this.stopoverData) {
      return 0;
    }
    
    if (Array.isArray(this.stopoverData.passengers) && this.stopoverData.passengers.length > 0) {
      // Logica per-passenger: somma gli extra di tutti i passeggeri
      let total = 0;
      for (let i = 0; i < this.stopoverData.passengers.length; i++) {
        const ps = this.stopoverData.passengers[i];
        total += ps.secondFlight?.extrasTotal || 0;
      }
      return total;
    } else {
      // Compatibilità: calcolo aggregato precedente
      return this.getSecondFlightExtrasPrice() * this.passengers.length;
    }
  }

  // Metodi per ottenere le classi effettive selezionate dai passeggeri
  getEffectiveFirstFlightClasses(): string {
    if (!this.isStopover || !this.stopoverData) {
      return 'Economy';
    }
    
    if (Array.isArray(this.stopoverData.passengers) && this.stopoverData.passengers.length > 0) {
      const classes = new Set<string>();
      for (const ps of this.stopoverData.passengers) {
        const className = ps.firstFlight?.ticketClass || this.stopoverData.firstFlight.autoClass;
        classes.add(className);
      }
      return Array.from(classes).join(', ');
    } else {
      return this.stopoverData.firstFlight.autoClass || 'Economy';
    }
  }

  getEffectiveSecondFlightClasses(): string {
    if (!this.isStopover || !this.stopoverData) {
      return 'Economy';
    }
    
    if (Array.isArray(this.stopoverData.passengers) && this.stopoverData.passengers.length > 0) {
      const classes = new Set<string>();
      for (const ps of this.stopoverData.passengers) {
        const className = ps.secondFlight?.ticketClass || this.stopoverData.secondFlight.autoClass;
        classes.add(className);
      }
      return Array.from(classes).join(', ');
    } else {
      return this.stopoverData.secondFlight.autoClass || 'Economy';
    }
  }

  // Metodo per ottenere la classe del biglietto per singolo passeggero nei voli con scalo
  getPassengerStopoverClasses(passenger: Passenger): string {
    if (!this.isStopover || !this.stopoverData) {
      return passenger.ticketClass || 'Economy';
    }
    
    if (Array.isArray(this.stopoverData.passengers) && this.stopoverData.passengers.length > 0) {
      // Correzione: passenger.index parte da 1, ma array parte da 0
      const arrayIndex = passenger.index - 1;
      const stopoverPassenger = this.stopoverData.passengers[arrayIndex];
      
      if (stopoverPassenger) {
        const firstClass = stopoverPassenger.firstFlight?.ticketClass || this.stopoverData.firstFlight.autoClass;
        const secondClass = stopoverPassenger.secondFlight?.ticketClass || this.stopoverData.secondFlight.autoClass;
        
        if (firstClass === secondClass) {
          return firstClass;
        } else {
          return `${firstClass} / ${secondClass}`;
        }
      }
    }
    
    const firstClass = this.stopoverData.firstFlight.autoClass || 'Economy';
    const secondClass = this.stopoverData.secondFlight.autoClass || 'Economy';
    return firstClass === secondClass ? firstClass : `${firstClass} / ${secondClass}`;
  }

  // Metodo per ottenere gli extra dettagliati per singolo passeggero nei voli con scalo
  getPassengerStopoverExtrasDetails(passenger: Passenger): Array<{name: string, price: number, flight: string}> {
    const extras: Array<{name: string, price: number, flight: string}> = [];
    
    if (!this.isStopover || !this.stopoverData) {
      // Per voli singoli, usa la logica esistente
      const extraIds = this.getSelectedExtrasIds(passenger);
      extraIds.forEach(extraId => {
        const name = this.getExtraName(extraId);
        if (name !== 'Extra non trovato') {
          extras.push({
            name: name,
            price: this.getExtraPrice(extraId),
            flight: ''
          });
        }
      });
      return extras;
    }
    
    if (Array.isArray(this.stopoverData.passengers) && this.stopoverData.passengers.length > 0) {
      // Correzione: passenger.index parte da 1, ma array parte da 0
      const arrayIndex = passenger.index - 1;
      const stopoverPassenger = this.stopoverData.passengers[arrayIndex];
      
      if (stopoverPassenger) {
        // Per i voli con scalo, invece di mostrare singoli extra che potrebbero non essere trovati,
        // mostriamo solo i totali se ci sono extra
        const firstExtrasTotal = stopoverPassenger.firstFlight?.extrasTotal || 0;
        const secondExtrasTotal = stopoverPassenger.secondFlight?.extrasTotal || 0;
        
        if (firstExtrasTotal > 0) {
          extras.push({
            name: 'Extra servizi',
            price: firstExtrasTotal,
            flight: 'Primo volo'
          });
        }
        
        if (secondExtrasTotal > 0) {
          extras.push({
            name: 'Extra servizi',
            price: secondExtrasTotal,
            flight: 'Secondo volo'
          });
        }
      }
    }
    
    return extras;
  }

  // Helper dinamico per prezzo unitario selezione manuale posto
  private getSeatSelectionUnitPrice(): number {
    if (!this.isStopover) {
      const v = parseFloat(localStorage.getItem('seatSelectionPrice') || '0');
      return isNaN(v) ? 0 : v;
    }
    const keys = ['seatSelection_firstFlight', 'seatSelection_secondFlight'];
    const vals: number[] = [];
    for (const k of keys) {
      try {
        const raw = localStorage.getItem(k);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        const v = parseFloat(parsed.seatSelectionPrice);
        if (!isNaN(v) && v > 0) vals.push(v);
      } catch {}
    }
    if (vals.length > 0) return Math.max(...vals);
    const breakdown = this.priceService.getPriceBreakdown();
    if (breakdown && breakdown.seatsPrice > 0 && breakdown.passengerCount > 0) {
      const unit = breakdown.seatsPrice / breakdown.passengerCount;
      if (unit > 0) return unit;
    }
    return 0;
  }
}
