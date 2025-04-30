import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';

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
  imports: [CommonModule, RouterLink],
  templateUrl: './user-page.component.html',
  styleUrl: './user-page.component.css'
})
export class UserPageComponent implements OnInit {
  user: User = {
    id: 1,
    firstName: 'Mario',
    lastName: 'Rossi',
    email: 'mario.rossi@email.com',
    birthDate: '1985-06-15'
  };

  tickets: Ticket[] = [
    {
      id: 1,
      flightCode: 'AI123',
      purchaseDate: '2023-12-10',
      ticketClass: 'Economy',
      departure: 'Roma FCO',
      arrival: 'Milano MXP',
      departureTime: '2023-12-15 08:00:00',
      arrivalTime: '2023-12-15 09:15:00',
      price: 99.99,
      status: 'upcoming',
      extras: [
        {
          id: 1,
          name: 'Bagaglio aggiuntivo',
          description: 'Bagaglio da stiva aggiuntivo (23kg)',
          price: 50.00
        }
      ],
      seat: {
        rowNumber: 1,
        seatLetter: 'A',
        hasMoreSpace: true
      }
    },
    {
      id: 2,
      flightCode: 'EW456',
      purchaseDate: '2023-11-20',
      ticketClass: 'Business',
      departure: 'Milano MXP',
      arrival: 'Parigi CDG',
      departureTime: '2023-12-16 10:30:00',
      arrivalTime: '2023-12-16 12:00:00',
      price: 229.99,
      status: 'completed',
      extras: [],
      seat: {
        rowNumber: 2,
        seatLetter: 'B',
        hasMoreSpace: false
      }
    }
  ];

  selectedTicket: Ticket | null = null;

  ngOnInit() {
    // Qui in futuro implementeremo la chiamata al servizio per ottenere i dati reali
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
