import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { CommonModule } from '@angular/common';
import { FlightService, Flight, Airline, FlightFilters, FlightWithStopover } from '../services/flight.service';
import { SearchService, SearchParams } from '../services/search.service';
import { PriceService } from '../services/price.service';
import { AuthService } from '../services/auth.service';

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
  
  // Ordinamento
  sortOption: 'none' | 'priceAsc' | 'priceDesc' | 'durationAsc' | 'durationDesc' = 'none';
  
  // Parametri di ricerca
  searchParams: SearchParams | null = null;
  hasSearchCriteria = false;
  
  constructor(
    private flightService: FlightService, 
    private searchService: SearchService,
    private priceService: PriceService,
    private authService: AuthService,
    private router: Router
  ) {}
  
  ngOnInit(): void {
    // Recupera i parametri di ricerca
    this.searchParams = this.searchService.getSearchParams();
    this.hasSearchCriteria = this.searchParams !== null && (
      !!(this.searchParams.from && this.searchParams.from.trim()) ||
      !!(this.searchParams.to && this.searchParams.to.trim()) ||
      !!(this.searchParams.departureDate && this.searchParams.departureDate.trim())
    );
    
    if (this.hasSearchCriteria) {
      console.log('🔍 Parametri di ricerca trovati:', this.searchParams);
      this.searchFlights();
    } else {
      console.log('❌ Nessun parametro di ricerca specifico, caricamento tutti i voli...');
      this.getFlights();
    }
    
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
        this.applySorting();
        this.loading = false;
      },
      error: (err) => {
        this.error = 'Errore nel caricamento dei voli. Riprova più tardi.';
        this.loading = false;
        console.error('Errore nel recupero dei voli:', err);
      }
    });
  }

  searchFlights(): void {
    if (!this.searchParams) return;
    
    this.loading = true;
    const filters: FlightFilters = {
      departureCity: this.searchParams.from && this.searchParams.from.trim() ? this.searchParams.from : undefined,
      arrivalCity: this.searchParams.to && this.searchParams.to.trim() ? this.searchParams.to : undefined,
      minPrice: this.minPrice,
      maxPrice: this.maxPrice,
      airlines: this.selectedAirlines.length > 0 && !this.allAirlinesSelected ? this.selectedAirlines : undefined
    };

    this.flightService.searchFlights(filters).subscribe({
      next: (flights) => {
        this.flights = flights;
        // Se entrambe le città sono impostate, calcoliamo gli scali usando l'intero set di voli
        if (this.searchParams?.from && this.searchParams?.to) {
          this.flightService.getFlights().subscribe({
            next: (allFlights) => {
              const allStopovers = this.flightService.calculateFlightsWithStopovers(allFlights);
              const fromVal = (this.searchParams && this.searchParams.from) ? this.searchParams.from.trim().toLowerCase() : '';
              const toVal = (this.searchParams && this.searchParams.to) ? this.searchParams.to.trim().toLowerCase() : '';
              this.flightsWithStopovers = allStopovers.filter(s =>
                s.firstFlight.departureCity.toLowerCase() === fromVal &&
                s.secondFlight.arrivalCity.toLowerCase() === toVal
              );
              this.applySorting();
              this.loading = false;
            },
            error: () => {
              // fallback: nessuno scalo
              this.flightsWithStopovers = [];
              this.applySorting();
              this.loading = false;
            }
          });
        } else {
          // Comportamento precedente: calcolo scali sui voli filtrati
          this.flightsWithStopovers = this.flightService.calculateFlightsWithStopovers(flights);
          this.applySorting();
          this.loading = false;
        }
        console.log('🔍 Risultati ricerca - Voli diretti:', this.flights.length);
        console.log('🔍 Risultati ricerca - Voli con scali:', this.flightsWithStopovers.length);
      },
      error: (err) => {
        this.error = 'Errore nella ricerca dei voli. Riprova più tardi.';
        this.loading = false;
        console.error('Errore nella ricerca dei voli:', err);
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

    // Se ci sono parametri di ricerca, includili nei filtri
    if (this.searchParams) {
      filters.departureCity = this.searchParams.from && this.searchParams.from.trim() ? this.searchParams.from : undefined;
      filters.arrivalCity = this.searchParams.to && this.searchParams.to.trim() ? this.searchParams.to : undefined;
    }
    
    this.flightService.searchFlights(filters).subscribe({
      next: (flights) => {
        this.flights = flights;
        // Se la ricerca ha entrambe le città, ricalcola gli scali con tutti i voli e filtra per from/to richiesti
        if (this.searchParams?.from && this.searchParams?.to) {
          this.flightService.getFlights().subscribe({
            next: (allFlights) => {
              const allStopovers = this.flightService.calculateFlightsWithStopovers(allFlights);
              const fromVal = (this.searchParams && this.searchParams.from) ? this.searchParams.from.trim().toLowerCase() : '';
              const toVal = (this.searchParams && this.searchParams.to) ? this.searchParams.to.trim().toLowerCase() : '';
              this.flightsWithStopovers = allStopovers.filter(s =>
                s.firstFlight.departureCity.toLowerCase() === fromVal &&
                s.secondFlight.arrivalCity.toLowerCase() === toVal
              );
              this.applySorting();
              this.loading = false;
            },
            error: () => {
              this.flightsWithStopovers = [];
              this.applySorting();
              this.loading = false;
            }
          });
        } else {
          this.flightsWithStopovers = this.flightService.calculateFlightsWithStopovers(flights);
          this.applySorting();
          this.loading = false;
        }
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

  // Durata del volo (in minuti) per ordinamento
  private getFlightDurationMinutes(flight: Flight): number {
    const departureTime = new Date(flight.departureRealTime).getTime();
    const arrivalTime = new Date(flight.arrivalRealTime).getTime();
    return Math.max(0, Math.round((arrivalTime - departureTime) / (1000 * 60)));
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
    if (!this.authService.isLoggedIn()) {
      this.router.navigate(['/login']);
      return;
    }
    this.priceService.saveSelectedFlight(flight);
  }

  // Ordinamento
  onSortChange(_: any) {
    this.applySorting();
  }

  private applySorting() {
    const opt = this.sortOption;
    if (opt === 'none') {
      return; // non applicare ordinamento finché non selezionato
    }

    // Ordina voli diretti
    this.flights = [...this.flights].sort((a, b) => {
      switch (opt) {
        case 'priceAsc':
          return (a.economyPrice ?? 0) - (b.economyPrice ?? 0);
        case 'priceDesc':
          return (b.economyPrice ?? 0) - (a.economyPrice ?? 0);
        case 'durationAsc':
          return this.getFlightDurationMinutes(a) - this.getFlightDurationMinutes(b);
        case 'durationDesc':
          return this.getFlightDurationMinutes(b) - this.getFlightDurationMinutes(a);
      }
    });

    // Ordina voli con scalo
    this.flightsWithStopovers = [...this.flightsWithStopovers].sort((a, b) => {
      switch (opt) {
        case 'priceAsc':
          return (a.totalPrice ?? 0) - (b.totalPrice ?? 0);
        case 'priceDesc':
          return (b.totalPrice ?? 0) - (a.totalPrice ?? 0);
        case 'durationAsc':
          return (a.totalDuration ?? 0) - (b.totalDuration ?? 0);
        case 'durationDesc':
          return (b.totalDuration ?? 0) - (a.totalDuration ?? 0);
      }
    });
  }

  // Metodo per selezionare un volo con scalo
  selectStopoverFlight(stopover: FlightWithStopover): void {
    if (!this.authService.isLoggedIn()) {
      this.router.navigate(['/login']);
      return;
    }
    
    console.log('✈️✈️ FLIGHTS - Selezionato volo con scalo:', stopover);
    
    // Inizializza il PriceService per gestire un volo con scalo
    this.priceService.initializeStopoverFlight(stopover.firstFlight, stopover.secondFlight);
    
    console.log('✈️✈️ FLIGHTS - PriceService inizializzato per volo con scalo');
  }

  // Metodi helper per il template
  isUserLoggedIn(): boolean {
    return this.authService.isLoggedIn();
  }

  getClassDisplayName(classType: string): string {
    switch(classType) {
      case 'economy': return 'Economy';
      case 'business': return 'Business';
      case 'first': return 'First Class';
      default: return 'Economy';
    }
  }

  formatDate(dateString: string): string {
    const date = new Date(dateString);
    const options: Intl.DateTimeFormatOptions = { 
      weekday: 'short', 
      day: 'numeric', 
      month: 'short' 
    };
    return date.toLocaleDateString('it-IT', options);
  }
}
