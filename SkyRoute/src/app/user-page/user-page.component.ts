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
  price: number; // Prezzo base del volo
  departure: string; // Nome della città di partenza
  arrival: string; // Nome della città di arrivo
  departureRealTime: string;
  arrivalRealTime: string;
  status: string;
  extras: Extra[];
  totalExtrasPrice: number;
  seat: {
    id: number;
    rowNumber: number;
    seatLetter: string;
    hasMoreSpace: boolean;
    seatClass: string;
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
        console.log('DEBUG - Tickets received:', tickets);
        this.tickets = tickets;
        // Log dei posti per debug
        tickets.forEach((ticket: any, index: number) => {
          console.log(`DEBUG - Ticket ${index + 1}:`, {
            id: ticket.id,
            flightCode: ticket.flightCode,
            seat: ticket.seat
          });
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
    const basePrice = ticket.price || 0;
    const extrasTotal = ticket.totalExtrasPrice || 0;
    return basePrice + extrasTotal;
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
