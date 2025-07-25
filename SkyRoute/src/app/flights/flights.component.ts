import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { CommonModule } from '@angular/common';
import { FlightService, Flight, Airline, FlightFilters, FlightWithStopover } from '../services/flight.service';
import { PriceService } from '../services/price.service';

@Component({
  selector: 'app-flights',
  standalone: true,
  imports: [FormsModule, RouterLink, CommonModule],
  templateUrl: './flights.component.html',
  styleUrls: ['./flights.component.css']
})
export class FlightsComponent implements OnInit {
  departureTime = '';
  arrivalTime   = '';
  priceRange: number = 0;
  
  // Proprietà per voli e compagnie aeree
  flights: Flight[] = [];
  flightsWithStopovers: FlightWithStopover[] = [];
  showStopovers: boolean = true; // Mostra i voli con scali per default
  airlines: Airline[] = [];
  selectedAirlines: string[] = [];
  allAirlinesSelected: boolean = true;
  loading = true;
  error = '';
  
  constructor(private flightService: FlightService, private priceService: PriceService) {}
  
  ngOnInit(): void {
    this.getFlights();
    this.getAirlines();
  }
  
  getFlights(): void {
    this.loading = true;
    this.flightService.getFlights().subscribe({
      next: (flights) => {
        this.flights = flights;
        // Calcola i voli con scali
        this.flightsWithStopovers = this.flightService.calculateFlightsWithStopovers(flights);
        console.log('Voli diretti:', this.flights.length);
        console.log('Voli con scali:', this.flightsWithStopovers.length);
        this.loading = false;
      },
      error: (err) => {
        this.error = 'Errore nel caricamento dei voli. Riprova più tardi.';
        this.loading = false;
        console.error('Errore nel recupero dei voli:', err);
      }
    });
  }
  
  getAirlines(): void {
    this.flightService.getAirlines().subscribe({
      next: (airlines) => {
        this.airlines = airlines;
        // Seleziona automaticamente tutte le compagnie aeree
        this.selectedAirlines = this.airlines.map(airline => airline.iataCode);
        this.allAirlinesSelected = true;
      },
      error: (err) => {
        console.error('Errore nel recupero delle compagnie aeree:', err);
      }
    });
  }
  
  onAirlineChange(event: Event, iataCode: string): void {
    const checkbox = event.target as HTMLInputElement;
    
    if (checkbox.checked) {
      if (!this.selectedAirlines.includes(iataCode)) {
        this.selectedAirlines.push(iataCode);
      }
    } else {
      this.selectedAirlines = this.selectedAirlines.filter(code => code !== iataCode);
    }
    
    // Aggiorna lo stato dell'opzione "Tutte"
    this.allAirlinesSelected = this.airlines.length > 0 && this.selectedAirlines.length === this.airlines.length;
    
    this.applyFilters();
  }
  
  toggleAllAirlines(event: Event): void {
    const checkbox = event.target as HTMLInputElement;
    this.allAirlinesSelected = checkbox.checked;
    
    if (checkbox.checked) {
      // Seleziona tutte le compagnie
      this.selectedAirlines = this.airlines.map(airline => airline.iataCode);
    } else {
      // Deseleziona tutte le compagnie
      this.selectedAirlines = [];
    }
    
    this.applyFilters();
  }
  
  isAirlineSelected(iataCode: string): boolean {
    return this.selectedAirlines.includes(iataCode);
  }
  
  toggleStopovers(event: Event): void {
    const checkbox = event.target as HTMLInputElement;
    this.showStopovers = checkbox.checked;
  }
  
  applyFilters(): void {
    this.loading = true;
    
    const filters: FlightFilters = {
      airlines: this.selectedAirlines.length > 0 && !this.allAirlinesSelected ? this.selectedAirlines : undefined,
      minPrice: this.minPrice,
      maxPrice: this.maxPrice
    };
    
    this.flightService.searchFlights(filters).subscribe({
      next: (flights) => {
        this.flights = flights;
        // Calcola i voli con scali dopo aver filtrato i voli diretti
        this.flightsWithStopovers = this.flightService.calculateFlightsWithStopovers(flights);
        this.loading = false;
      },
      error: (err) => {
        this.error = 'Errore nell\'applicazione dei filtri. Riprova più tardi.';
        this.loading = false;
        console.error('Errore nel filtraggio dei voli:', err);
      }
    });
  }
  
  // Filtra i voli con scali in base alle compagnie aeree selezionate
  filterStopovers(): FlightWithStopover[] {
    if (this.allAirlinesSelected) {
      return this.flightsWithStopovers;
    }
    
    return this.flightsWithStopovers.filter(stopover => {
      const firstFlightAirline = stopover.firstFlight.airline?.iataCode;
      const secondFlightAirline = stopover.secondFlight.airline?.iataCode;
      
      return (
        firstFlightAirline && 
        secondFlightAirline && 
        this.selectedAirlines.includes(firstFlightAirline) && 
        this.selectedAirlines.includes(secondFlightAirline)
      );
    });
  }
  
  // Metodo per calcolare la durata del volo
  calculateFlightDuration(flight: Flight): string {
    const departureTime = new Date(flight.departureRealTime).getTime();
    const arrivalTime = new Date(flight.arrivalRealTime).getTime();
    const durationInMinutes = (arrivalTime - departureTime) / (1000 * 60);
    
    const hours = Math.floor(durationInMinutes / 60);
    const minutes = Math.floor(durationInMinutes % 60);
    
    return `${hours}h ${minutes.toString().padStart(2, '0')}m`;
  }
  
  // Formatta il tempo in ore e minuti
  formatDuration(durationInMinutes: number): string {
    const hours = Math.floor(durationInMinutes / 60);
    const minutes = Math.floor(durationInMinutes % 60);
    
    return `${hours}h ${minutes.toString().padStart(2, '0')}m`;
  }

  onDepartureChange(newDep: string) {
    this.departureTime = newDep;
    // se arrival è già prima di dep, lo riallineo a dep
    if (this.arrivalTime && this.arrivalTime < newDep) {
      this.arrivalTime = newDep;
    }
  }

  onArrivalChange(newArr: string) {
    this.arrivalTime = newArr;
    // se dep è già dopo arr, lo riallineo ad arr
    if (this.departureTime && this.departureTime > newArr) {
      this.departureTime = newArr;
    }
  }

  departureTime2 = '';
  arrivalTime2   = '';

  onDepartureChange2(newDep: string) {
    this.departureTime2 = newDep;
    // se arrival è già prima di dep, lo riallineo a dep
    if (this.arrivalTime2 && this.arrivalTime2 < newDep) {
      this.arrivalTime2 = newDep;
    }
  }

  onArrivalChange2(newArr: string) {
    this.arrivalTime2 = newArr;
    // se dep è già dopo arr, lo riallineo ad arr
    if (this.departureTime2 && this.departureTime2 > newArr) {
      this.departureTime2 = newArr;
    }
  }
  minPrice: number | null = null;
  maxPrice: number | null = null;

  onMinPriceChange(newMin: any) {
    const parsed = newMin === '' || newMin === null ? null : +newMin;
    this.minPrice = (parsed !== null && parsed < 0) ? 0 : parsed;
  }

  onMaxPriceChange(newMax: any) {
    const parsed = newMax === '' || newMax === null ? null : +newMax;
    this.maxPrice = (parsed !== null && parsed < 0) ? 0 : parsed;
  }

  onMinBlur() {
    if (
      this.minPrice !== null &&
      this.maxPrice !== null &&
      this.maxPrice < this.minPrice
    ) {
      this.maxPrice = this.minPrice;
    }
    this.applyFilters();
  }

  onMaxBlur() {
    if (
      this.maxPrice !== null &&
      this.minPrice !== null &&
      this.minPrice > this.maxPrice
    ) {
      this.minPrice = this.maxPrice;
    }
    this.applyFilters();
  }

  // blocca il segno meno (e altri tasti indesiderati)
  preventMinus(event: KeyboardEvent) {
    const blocked = ['-','e','+'];
    if (blocked.includes(event.key)) {
      event.preventDefault();
    }
  }

  // blocca anche il paste di un valore che inizia con "-"
  preventPasteNegative(event: ClipboardEvent) {
    const text = event.clipboardData?.getData('text') || '';
    if (text.trim().startsWith('-')) {
      event.preventDefault();
    }
  }

  // Metodo per selezionare un volo diretto
  selectFlight(flight: Flight): void {
    this.priceService.saveSelectedFlight(flight);
  }

  // Metodo per selezionare un volo con scalo
  selectStopoverFlight(stopover: FlightWithStopover): void {
    // Per i voli con scalo, usiamo il primo volo come base
    this.priceService.saveSelectedFlight(stopover.firstFlight);
  }
}


