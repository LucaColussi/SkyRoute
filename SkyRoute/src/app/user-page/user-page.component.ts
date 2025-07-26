import { Component, OnInit } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { AuthService } from '../services/auth.service';
import { HttpClient } from '@angular/common/http';
import { CommonModule } from '@angular/common';

interface User {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  birthDate: string;
}

interface Extra {
  id: number;
  name: string;
  description: string;
  price: number;
}

interface Flight {
  flightCode: string;
  departureRealTime: string;
  arrivalRealTime: string;
  departureTime?: string;
  arrivalTime?: string;
  airline: {
    name: string;
    iataCode: string;
  };
  airplane: {
    registration: string;
    model: string;
    hasWifi: boolean;
  };
}

interface Ticket {
  id: number;
  flightCode: string;
  purchaseDate: string;
  ticketClass: string;
  departure: string;
  arrival: string;
  departureRealTime: string;
  arrivalRealTime: string;
  price: number;
  status: string;
  passengerFirstName: string;
  passengerLastName: string;
  seat?: {
    id: number;
    rowNumber: number;
    seatLetter: string;
    hasMoreSpace: boolean;
    seatClass: string;
  };
  flight?: Flight;
  extras: Extra[];
  seatSelectionPrice?: number;
  isSeatManuallySelected?: boolean;
}

@Component({
  selector: 'app-user-page',
  standalone: true,
  imports: [FormsModule, ReactiveFormsModule, CommonModule, RouterLink],
  templateUrl: './user-page.component.html',
  styleUrl: './user-page.component.css'
})
export class UserPageComponent implements OnInit {

  userForm: FormGroup;
  user: User | null = null;
  tickets: Ticket[] = [];
  selectedTicket: Ticket | null = null;
  loading = true;
  error = '';

  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    private router: Router,
    private http: HttpClient
  ) {
    this.userForm = this.fb.group({
      id: [''],
      firstName: [''],
      lastName: [''],
      email: [''],
      birthDate: ['']
    });
  }

  ngOnInit() {
    // Verifica se l'utente è autenticato
    if (!this.authService.isLoggedIn()) {
      this.router.navigate(['/login']);
      return;
    }

    this.loading = true;

    // Recupera i dati dell'utente
    this.authService.getCurrentUser().subscribe({
      next: (user) => {
        this.user = user;
        this.userForm.patchValue(user);
        this.loading = false;
      },
      error: (error: any) => {
        console.error('Errore nel recuperare i dati utente', error);
        this.error = 'Impossibile caricare i dati dell\'utente. Verificare la connessione al server.';
        this.loading = false;
      }
    });

    // Recupera i biglietti dell'utente con tutte le informazioni correlate
    console.log('🎫 INIZIO - Caricamento biglietti utente');
    this.authService.getUserTickets().subscribe({
      next: (tickets) => {
        console.log('🎫 RISPOSTA RAW dal backend:', tickets);
        console.log('🎫 Tipo di risposta:', typeof tickets);
        console.log('🎫 È un array?', Array.isArray(tickets));
        console.log('🎫 Numero di biglietti ricevuti:', tickets ? tickets.length : 'tickets è null/undefined');
        
        if (tickets && tickets.length > 0) {
          console.log('🎫 PRIMO BIGLIETTO (esempio):', JSON.stringify(tickets[0], null, 2));
          console.log('🔍 ANALISI STRUTTURA PRIMO BIGLIETTO:');
          console.log('🔍 Tutte le proprietà:', Object.keys(tickets[0]));
          console.log('🔍 departure:', tickets[0].departure);
          console.log('🔍 arrival:', tickets[0].arrival);
          console.log('🔍 flightCode:', tickets[0].flightCode);
          console.log('🔍 price:', tickets[0].price);
          console.log('🔍 status:', tickets[0].status);
          
          // Controlliamo se ci sono proprietà con nomi diversi
          console.log('🔍 TUTTE LE PROPRIETÀ DEL BIGLIETTO:');
          for (const [key, value] of Object.entries(tickets[0])) {
            console.log(`🔍 ${key}:`, value);
          }
          
          tickets.forEach((ticket, index) => {
            console.log(`🎫 BIGLIETTO ${index + 1}:`, {
              id: ticket.id,
              flightCode: ticket.flightCode,
              departure: ticket.departure,
              arrival: ticket.arrival,
              ticketClass: ticket.ticketClass,
              price: ticket.price,
              status: ticket.status,
              seat: ticket.seat,
              flight: ticket.flight,
              extras: ticket.extras
            });
          });
        } else {
          console.log('🎫 NESSUN BIGLIETTO TROVATO O ARRAY VUOTO');
        }
        
        // Aggiungo i dati mancanti per flight e airline se non sono presenti
        this.tickets = tickets.map(ticket => {
          console.log('🔧 MAPPING BIGLIETTO:', ticket);
          
          // Proviamo a mappare i campi con nomi diversi
          const mappedTicket = {
            id: ticket.id || ticket.ticket_id || ticket.ticketId,
            flightCode: ticket.flightCode || ticket.flight_code || ticket.code || ticket.flight?.flightCode || ticket.flight?.code,
            departure: ticket.departure || ticket.departureCity || ticket.departure_city || ticket.origin || ticket.from,
            arrival: ticket.arrival || ticket.arrivalCity || ticket.arrival_city || ticket.destination || ticket.to,
            price: ticket.price || ticket.cost || ticket.amount || ticket.totalPrice || ticket.total_price,
            status: ticket.status || ticket.state || ticket.booking_status || 'active',
            ticketClass: ticket.ticketClass || ticket.ticket_class || ticket.class || ticket.type || 'Economy',
            purchaseDate: ticket.purchaseDate || ticket.purchase_date || ticket.created_at || ticket.bookingDate,
            departureRealTime: ticket.departureRealTime || ticket.departure_time || ticket.departureTime,
            arrivalRealTime: ticket.arrivalRealTime || ticket.arrival_time || ticket.arrivalTime,
            passengerFirstName: ticket.passengerFirstName || ticket.passenger_first_name || '',
            passengerLastName: ticket.passengerLastName || ticket.passenger_last_name || '',
            seat: ticket.seat || ticket.seatInfo || ticket.seat_info,
            flight: ticket.flight || ticket.flightInfo || ticket.flight_info,
            extras: ticket.extras || ticket.services || ticket.additional_services || [],
            // ✅ AGGIUNTO: Proprietà per la selezione manuale del posto
            isSeatManuallySelected: ticket.isSeatManuallySelected || false,
            seatSelectionPrice: ticket.seatSelectionPrice || 0
          };
          
          console.log('🔧 BIGLIETTO MAPPATO CON SEAT SELECTION:', {
            id: mappedTicket.id,
            isSeatManuallySelected: mappedTicket.isSeatManuallySelected,
            seatSelectionPrice: mappedTicket.seatSelectionPrice,
            originalIsSeatManuallySelected: ticket.isSeatManuallySelected,
            originalSeatSelectionPrice: ticket.seatSelectionPrice
          });
          
          console.log('🔧 BIGLIETTO MAPPATO:', mappedTicket);
          
          // Ora applichiamo la logica esistente al biglietto mappato
          
          // Assicuriamoci che flight esista
          if (!mappedTicket.flight) {
            mappedTicket.flight = {
              flightCode: mappedTicket.flightCode,
              departureRealTime: mappedTicket.departureRealTime,
              arrivalRealTime: mappedTicket.arrivalRealTime,
              airline: {
                name: 'Informazione non disponibile',
                iataCode: '--'
              },
              airplane: {
                registration: 'Informazione non disponibile',
                model: 'Informazione non disponibile',
                hasWifi: false
              }
            };
          } else {
            // Assicuriamoci che airline e airplane esistano
            if (!mappedTicket.flight.airline) {
              mappedTicket.flight.airline = {
                name: 'Informazione non disponibile',
                iataCode: '--'
              };
            }
            if (!mappedTicket.flight.airplane) {
              mappedTicket.flight.airplane = {
                registration: 'Informazione non disponibile',
                model: 'Informazione non disponibile',
                hasWifi: false
              };
            }
          }
          
          // Assicuriamoci che seat esista
          if (!mappedTicket.seat) {
            mappedTicket.seat = {
              id: 0,
              rowNumber: 0,
              seatLetter: '-',
              hasMoreSpace: false
            };
          }
          
          // Assicuriamoci che extras esista
          if (!mappedTicket.extras || !Array.isArray(mappedTicket.extras)) {
            mappedTicket.extras = [];
          }
          
          console.log('🔧 BIGLIETTO FINALE PROCESSATO CON SEAT SELECTION:', {
            id: mappedTicket.id,
            flightCode: mappedTicket.flightCode,
            seat: `${mappedTicket.seat?.rowNumber || '?'}${mappedTicket.seat?.seatLetter || '?'}`,
            isSeatManuallySelected: mappedTicket.isSeatManuallySelected,
            seatSelectionPrice: mappedTicket.seatSelectionPrice
          });
          
          return mappedTicket;
        });
        
        console.log('🎫 BIGLIETTI DOPO ELABORAZIONE:', this.tickets);
        console.log('🎫 Numero finale di biglietti:', this.tickets.length);
        this.tickets.forEach((ticket, index) => {
          console.log(`🎫 BIGLIETTO FINALE ${index + 1}:`, {
            id: ticket.id,
            flightCode: ticket.flightCode,
            departure: ticket.departure,
            arrival: ticket.arrival,
            ticketClass: ticket.ticketClass,
            price: ticket.price,
            status: ticket.status,
            hasValidSeat: !!ticket.seat,
            hasValidFlight: !!ticket.flight,
            hasValidExtras: !!ticket.extras
          });
        });
        
        this.loading = false;
        console.log('🎫 FINE - Caricamento biglietti completato');
      },
      error: (error: any) => {
        console.error('💥 ERRORE nel recuperare i biglietti:', error);
        console.error('💥 Status code:', error.status);
        console.error('💥 Messaggio errore:', error.message);
        console.error('💥 Errore completo:', JSON.stringify(error, null, 2));
        this.error = 'Impossibile caricare i biglietti. Verificare la connessione al server.';
        this.loading = false;
        // Mostro comunque la pagina dell'utente anche se non possiamo caricare i biglietti
        this.tickets = [];
        console.log('🎫 Array biglietti impostato vuoto a causa dell\'errore');
      }
    });
  }

  logout() {
    this.authService.logout();
    this.router.navigate(['/login']);
  }

  getStatusColor(status: string): string {
    switch(status) {
      case 'upcoming': return 'text-blue-600';
      case 'completed': return 'text-green-600';
      case 'cancelled': return 'text-red-600';
      default: return '';
    }
  }

  showTicketDetails(ticket: Ticket) {
    this.selectedTicket = ticket;
  }

  closeTicketDetails() {
    this.selectedTicket = null;
  }

  getStatusText(status: string): string {
    switch(status) {
      case 'upcoming': return 'In arrivo';
      case 'completed': return 'Completato';
      case 'cancelled': return 'Cancellato';
      default: return status;
    }
  }

  getTotalPrice(ticket: Ticket): number {
    const extrasTotal = ticket.extras.reduce((sum, extra) => sum + extra.price, 0);
    const seatSelectionPrice = (ticket as any).seatSelectionPrice || 0;
    return ticket.price + extrasTotal + seatSelectionPrice;
  }

  getClassColor(ticketClass: string): string {
    switch(ticketClass) {
      case 'Economy': return 'text-blue-600';
      case 'Business': return 'text-purple-600';
      case 'First Class': return 'text-amber-600';
      default: return '';
    }
  }

  // Metodo per verificare se il posto è stato scelto manualmente
  hasSeatSelection(ticket: Ticket): boolean {
    // Prima controlla il flag specifico se è disponibile
    if (ticket.isSeatManuallySelected !== undefined) {
      return ticket.isSeatManuallySelected;
    }
    
    // Fallback: se c'è un seatSelectionPrice > 0, probabilmente è stato scelto manualmente
    return (ticket.seatSelectionPrice && ticket.seatSelectionPrice > 0) || false;
  }

  // Metodo per ottenere il testo descrittivo della selezione posto
  getSeatSelectionText(ticket: Ticket): string {
    if (this.hasSeatSelection(ticket)) {
      return `Posto ${ticket.seat?.rowNumber || '-'}${ticket.seat?.seatLetter || '-'} selezionato manualmente`;
    } else if (ticket.seat) {
      return `Posto ${ticket.seat?.rowNumber || '-'}${ticket.seat?.seatLetter || '-'} assegnato automaticamente`;
    } else {
      return 'Posto non ancora assegnato';
    }
  }

  // Metodo per ottenere l'icona della selezione posto
  getSeatSelectionIcon(ticket: Ticket): string {
    return this.hasSeatSelection(ticket) ? '🎯' : '🔄';
  }
}
