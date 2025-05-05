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
  extras: Extra[];
  seat: {
    id: number;
    rowNumber: number;
    seatLetter: string;
    hasMoreSpace: boolean;
  };
  flight: Flight;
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
    this.authService.getUserTickets().subscribe({
      next: (tickets) => {
        // Aggiungo i dati mancanti per flight e airline se non sono presenti
        this.tickets = tickets.map(ticket => {
          // Assicuriamoci che flight esista
          if (!ticket.flight) {
            ticket.flight = {
              flightCode: ticket.flightCode,
              departureRealTime: ticket.departureRealTime,
              arrivalRealTime: ticket.arrivalRealTime,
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
            if (!ticket.flight.airline) {
              ticket.flight.airline = {
                name: 'Informazione non disponibile',
                iataCode: '--'
              };
            }
            if (!ticket.flight.airplane) {
              ticket.flight.airplane = {
                registration: 'Informazione non disponibile',
                model: 'Informazione non disponibile',
                hasWifi: false
              };
            }
          }
          
          // Assicuriamoci che seat esista
          if (!ticket.seat) {
            ticket.seat = {
              id: 0,
              rowNumber: 0,
              seatLetter: '-',
              hasMoreSpace: false
            };
          }
          
          // Assicuriamoci che extras esista
          if (!ticket.extras || !Array.isArray(ticket.extras)) {
            ticket.extras = [];
          }
          
          return ticket;
        });
        this.loading = false;
      },
      error: (error: any) => {
        console.error('Errore nel recuperare i biglietti', error);
        this.error = 'Impossibile caricare i biglietti. Verificare la connessione al server.';
        this.loading = false;
        // Mostro comunque la pagina dell'utente anche se non possiamo caricare i biglietti
        this.tickets = [];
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
    return ticket.price + extrasTotal;
  }

  getClassColor(ticketClass: string): string {
    switch(ticketClass) {
      case 'Economy': return 'text-blue-600';
      case 'Business': return 'text-purple-600';
      case 'First Class': return 'text-amber-600';
      default: return '';
    }
  }
}
