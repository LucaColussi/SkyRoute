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
    
    // Prepara i dati per il backend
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
    this.router.navigate(['/luggages']);
  }
}
