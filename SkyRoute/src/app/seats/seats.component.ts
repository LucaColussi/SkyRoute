// seats.component.ts
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router } from '@angular/router';

@Component({
  selector: 'app-seats',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './seats.component.html',
  styleUrls: ['./seats.component.css']
})
export class SeatsComponent implements OnInit {
  // 'best' for choosing best seats, 'random' for random assignment
  selectedOption: 'best' | 'random' | null = null;
  // Dati di esempio del volo (da sostituire con dati reali)
  flightData = {
    id: 1, // ID fittizio per demo
    flightCode: 'AI123',
    airline: 'Ryanair Airlines',
    departure: 'Roma',
    arrival: 'Parigi',
    departureDate: '5 Maggio 2025'
  };

  constructor(private router: Router) {}
  
  ngOnInit(): void {
    // Recupera info volo se disponibile
    const storedFlightCode = localStorage.getItem('selectedFlightCode');
    if (!storedFlightCode) {
      // In un'app reale, dovremmo reindirizzare alla selezione volo
      // ma per ora usiamo i dati di esempio
      localStorage.setItem('selectedFlightCode', this.flightData.flightCode);
    }
  }

  selectOption(option: 'best' | 'random'): void {
    this.selectedOption = option;
  }
  
  navigateToSeatSelection(): void {
    // Assicuriamoci che il codice del volo sia salvato
    localStorage.setItem('selectedFlightCode', this.flightData.flightCode);
    this.router.navigate(['/seats-selection']);
  }

  selectBestSeats(): void {
    // Salva il flightCode nel localStorage e l'ID del volo
    if (this.flightData) {
      localStorage.setItem('selectedFlightCode', this.flightData.flightCode);
      localStorage.setItem('selectedFlightId', this.flightData.id.toString());
    }
    // Redirect alla pagina di selezione posti
    this.router.navigate(['/seats-selection']);
  }
  
  bookSeats(): void {
    // Salva il flightCode nel localStorage e l'ID del volo
    localStorage.setItem('selectedFlightCode', this.flightData.flightCode);
    localStorage.setItem('selectedFlightId', this.flightData.id.toString());
    // Redirect alla pagina di prenotazione
    this.router.navigate(['/booking']);
  }
}