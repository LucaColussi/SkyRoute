import { Component, OnInit } from '@angular/core';
import { RouterLink, Router } from '@angular/router';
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

interface Ticket {
  id: number;
  flightCode: string;
  purchaseDate: string;
  ticketClass: 'Economy' | 'Business' | 'First Class';
  departure: string;
  arrival: string;
  departureTime: string;
  arrivalTime: string;
  price: number;
  status: 'upcoming' | 'completed' | 'cancelled';
  extras: Extra[];
  seat: {
    rowNumber: number;
    seatLetter: string;
    hasMoreSpace: boolean;
  };
}

@Component({
  selector: 'app-user-page',
  standalone: true,
  imports: [RouterLink, FormsModule, ReactiveFormsModule, CommonModule],
  templateUrl: './user-page.component.html',
  styleUrl: './user-page.component.css'
})
export class UserPageComponent implements OnInit {

  userForm: FormGroup;
  user: User | null = null;
  tickets: Ticket[] = [];
  selectedTicket: Ticket | null = null;

  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    private router: Router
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

    // Recupera i dati dell'utente
    this.authService.getCurrentUser().subscribe({
      next: (user) => {
        this.user = user;
        this.userForm.patchValue(user);
      },
      error: (error) => {
        console.error('Errore nel recuperare i dati utente', error);
        this.router.navigate(['/login']);
      }
    });

    // Recupera i biglietti dell'utente
    this.authService.getUserTickets().subscribe({
      next: (tickets) => {
        this.tickets = tickets;
      },
      error: (error) => {
        console.error('Errore nel recuperare i biglietti', error);
      }
    });
  }

  logout() {
    this.authService.logout().subscribe({
      next: () => {
        this.router.navigate(['/login']);
      },
      error: (error) => {
        console.error('Errore durante il logout', error);
      }
    });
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
}
