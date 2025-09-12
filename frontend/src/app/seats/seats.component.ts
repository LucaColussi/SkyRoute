// seats.component.ts
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router, ActivatedRoute } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { environment } from '../../environments/environment';
import { PriceService } from '../services/price.service';

interface Passenger {
  type: string;
  index: number;
  salutation: string;
  firstName: string;
  lastName: string;
}

@Component({
  selector: 'app-seats',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: './seats.component.html',
  styleUrls: ['./seats.component.css']
})
export class SeatsComponent implements OnInit {
  // 'best' for choosing best seats, 'random' for random assignment
  selectedOption: 'best' | 'random' | null = null;
  
  // Nuova proprietà per la classe selezionata per l'assegnazione casuale
  selectedRandomClass: 'economy' | 'business' | 'first' | null = null;
  
  // Dati di esempio del volo (da sostituire con dati reali)
  flightData = {
    id: 1, // ID fittizio per demo
    flightCode: 'AI123',
    airline: 'Ryanair Airlines',
    departure: 'Roma',
    arrival: 'Parigi',
    departureDate: '5 Maggio 2025',
    economyPrice: 99.99,
    businessPrice: 199.99,
    firstClassPrice: 399.99
  };
  
  // Passeggeri recuperati dal localStorage
  passengers: Passenger[] = [];
  
  loading = true;
  error: string | null = null;
  // Prezzo selezione manuale posto (derivato dalla compagnia del volo)
  manualSeatPrice: number | null = null;

  constructor(
    public router: Router,
    private route: ActivatedRoute,
    private http: HttpClient,
    private priceService: PriceService
  ) {}
  
  ngOnInit(): void {
    this.loading = true;
    
    // Query params hanno priorità e sincronizzano nel localStorage
    const qp = this.route.snapshot.queryParams;
    const qpFlightId = qp['flightId'] ? String(qp['flightId']) : null;
    const qpFlightCode = qp['flightCode'] ? String(qp['flightCode']) : null;

    if (qpFlightId) {
      localStorage.setItem('selectedFlightId', qpFlightId);
    }
    if (qpFlightCode) {
      localStorage.setItem('selectedFlightCode', qpFlightCode);
    }

    // Recupera l'ID/codice del volo dal localStorage (aggiornato)
    const flightId = localStorage.getItem('selectedFlightId');
    const flightCode = localStorage.getItem('selectedFlightCode');
    
    // Recupera i passeggeri dal localStorage
    const savedPassengersString = localStorage.getItem('passengers');
    if (savedPassengersString) {
      try {
        this.passengers = JSON.parse(savedPassengersString);
      } catch (error) {
        console.error('Errore nel parsing dei passeggeri:', error);
        this.error = 'Errore nel recupero dei dati dei passeggeri';
      }
    }

    // Controlla se stiamo gestendo un volo con scalo
    if (this.priceService.isStopoverFlight()) {
      this.handleStopoverFlight();
    } else if (flightId) {
      // Volo singolo - carica i dettagli del volo dall'API utilizzando l'ID
      this.loadFlightDetails(Number(flightId));
    } else if (flightCode) {
      // Se non c'è l'ID ma c'è il codice del volo, usa quello
      this.flightData.flightCode = flightCode;
      this.loading = false;
    } else {
      // Non ci sono dati del volo nel localStorage
      console.warn('Nessun dato di volo trovato nel localStorage');
      this.error = 'Nessun volo selezionato';
      this.loading = false;
    }
  }

  // Gestisce il caricamento dei dati per voli con scalo
  private handleStopoverFlight(): void {
    const currentFlight = this.priceService.getCurrentFlight();
    if (!currentFlight) {
      this.error = 'Errore nel recupero dei dati del volo con scalo';
      this.loading = false;
      return;
    }

    console.log('🛫 SEATS - Gestione volo con scalo, volo corrente:', currentFlight);
    console.log('🛫 SEATS - Step corrente:', this.priceService.getCurrentFlightStep());

    // Carica i dettagli del volo corrente
    this.loadFlightDetails(currentFlight.id);
  }
  
  loadFlightDetails(flightId: number): void {
    this.http.get<any>(`${environment.apiUrl}/public/flights/id/${flightId}`).subscribe({
      next: (flight) => {
        this.flightData = {
          id: flight.id,
          flightCode: flight.flightCode,
          airline: flight.airline?.name || 'Compagnia sconosciuta',
          departure: flight.departureCity,
          arrival: flight.arrivalCity,
          departureDate: new Date(flight.departureRealTime).toLocaleDateString('it-IT'),
          economyPrice: flight.economyPrice || 99.99,
          businessPrice: flight.businessPrice || 199.99,
          firstClassPrice: flight.firstClassPrice || 399.99
        };
        // Carica il prezzo "Selezione posto manuale" dal catalogo public extras del volo
        const flightCode = flight.flightCode;
        this.http.get<any>(`${environment.apiUrl}/public/flights/${flightCode}/extras`).subscribe({
          next: (extrasRes) => {
            const manual = (extrasRes?.flightExtras || []).find((x: any) => x.name === 'Selezione posto manuale');
            this.manualSeatPrice = manual && typeof manual.price === 'number' ? manual.price : 0;
          },
          error: () => {
            this.manualSeatPrice = 0;
          }
        });
        this.loading = false;
      },
      error: (err) => {
        console.error('Errore nel caricamento dei dettagli del volo:', err);
        this.error = 'Impossibile caricare i dettagli del volo';
        this.loading = false;
      }
    });
  }

  selectOption(option: 'best' | 'random'): void {
    this.selectedOption = option;
    // Reset della classe selezionata quando si cambia opzione
    if (option !== 'random') {
      this.selectedRandomClass = null;
    }
  }
  
  // Nuova funzione per selezionare la classe per l'assegnazione casuale
  selectRandomClass(className: 'economy' | 'business' | 'first'): void {
    this.selectedRandomClass = className;
  }
  
  // Nuova funzione per gestire il continua con assegnazione casuale
  continueWithRandomSeats(): void {
    if (this.selectedOption === 'random' && this.selectedRandomClass) {
      // Salva il flightCode nel localStorage e l'ID del volo
      localStorage.setItem('selectedFlightCode', this.flightData.flightCode);
      localStorage.setItem('selectedFlightId', this.flightData.id.toString());
      
      // Per i voli con scalo, salva i dati separatamente per ogni volo
      if (this.priceService.isStopoverFlight()) {
        const currentStep = this.priceService.getCurrentFlightStep();
        if (currentStep === 'first' || currentStep === 'second') {
          this.saveStopoverSeatSelection(currentStep, false, '0.00'); // false = automatico
          console.log(`🎲 SEATS DEBUG - Volo con scalo ${currentStep}: selezione automatica salvata`);
        }
      } else {
        // Volo singolo (comportamento esistente)
        localStorage.setItem('isSeatsManuallySelected', 'false');
        localStorage.setItem('seatSelectionPrice', '0.00');
        console.log('🎲 SEATS DEBUG - Volo singolo: selezione automatica salvata');
      }
      
      localStorage.setItem('selectedRandomClass', this.selectedRandomClass);
      
      // IMPORTANTE: Aggiorna i passeggeri con la classe selezionata e assegnazione automatica
      const updatedPassengers = this.passengers.map(passenger => ({
        ...passenger,
        ticketClass: this.capitalizeFirstLetter(this.selectedRandomClass!),
        assignedSeatId: -1, // -1 indica assegnazione automatica
        isManuallySelected: false
      }));
      
      // Salva i passeggeri aggiornati nel localStorage
      localStorage.setItem('passengers', JSON.stringify(updatedPassengers));
      
      console.log('🎲 SEATS DEBUG - continueWithRandomSeats():');
      console.log('🎲 SEATS DEBUG - selectedRandomClass impostato a:', localStorage.getItem('selectedRandomClass'));
      console.log('🎲 SEATS DEBUG - Passeggeri aggiornati:', updatedPassengers);
      
      // Gestisci la navigazione per voli con scalo
      this.handleStopoverNavigation();
    }
  }

  // Gestisce la navigazione per voli con scalo
  private handleStopoverNavigation(): void {
    if (this.priceService.isStopoverFlight()) {
      const currentStep = this.priceService.getCurrentFlightStep();
      
      if (currentStep === 'first') {
        // Completa il primo volo e vai agli extra del primo volo
        console.log('🛫 SEATS - Completamento primo volo, passaggio agli extra');
        this.router.navigate(['/luggages']);
      } else if (currentStep === 'second') {
        // Completa il secondo volo e vai agli extra del secondo volo
        console.log('🛫 SEATS - Completamento secondo volo, passaggio agli extra');
        this.router.navigate(['/luggages']);
      }
    } else {
      // Volo singolo - vai direttamente agli extra
      this.router.navigate(['/luggages']);
    }
  }

  // Salva le informazioni di selezione posti per voli con scalo
  private saveStopoverSeatSelection(flightStep: 'first' | 'second', isManual: boolean, price: string): void {
    const storageKey = `seatSelection_${flightStep}Flight`;
    const seatSelectionData = {
      isManuallySelected: isManual,
      seatSelectionPrice: price,
      timestamp: new Date().toISOString()
    };
    
    localStorage.setItem(storageKey, JSON.stringify(seatSelectionData));
    console.log(`💾 STOPOVER SEATS - Salvato ${storageKey}:`, seatSelectionData);
  }

  // Recupera le informazioni di selezione posti per voli con scalo
  private getStopoverSeatSelection(flightStep: 'first' | 'second'): {isManuallySelected: boolean, seatSelectionPrice: string} | null {
    const storageKey = `seatSelection_${flightStep}Flight`;
    const data = localStorage.getItem(storageKey);
    
    if (data) {
      try {
        const parsed = JSON.parse(data);
        return {
          isManuallySelected: parsed.isManuallySelected,
          seatSelectionPrice: parsed.seatSelectionPrice
        };
      } catch (e) {
        console.error(`Errore nel parsing di ${storageKey}:`, e);
      }
    }
    
    return null;
  }
  
  // Utility function per capitalizzare la prima lettera
  capitalizeFirstLetter(string: string): string {
    return string.charAt(0).toUpperCase() + string.slice(1);
  }
  
  // Funzione per ottenere il prezzo di una classe specifica
  getClassPrice(className: 'economy' | 'business' | 'first'): number {
    switch (className) {
      case 'economy':
        return this.flightData.economyPrice;
      case 'business':
        return this.flightData.businessPrice;
      case 'first':
        return this.flightData.firstClassPrice;
      default:
        return 0;
    }
  }
  
  // Metodo per calcolare il prezzo totale basato sui passeggeri e la classe Economy
  calculateTotalPrice(): number {
    console.log('🧮 calculateTotalPrice chiamato');
    console.log('🧮 passengers:', this.passengers);
    console.log('🧮 flightData:', this.flightData);
    
    if (!this.passengers || this.passengers.length === 0) {
      console.log('🧮 Nessun passeggero trovato, ritorno 0');
      return 0;
    }
    
    // Per il momento calcoliamo solo il prezzo base Economy per tutti i passeggeri
    // (la selezione della classe sarà gestita successivamente)
    const basePrice = this.flightData.economyPrice || 0;
    const totalPassengers = this.passengers.length;
    const total = basePrice * totalPassengers;
    
    console.log('🧮 basePrice:', basePrice);
    console.log('🧮 totalPassengers:', totalPassengers);
    console.log('🧮 total calcolato:', total);
    
    return total;
  }
  
  navigateToSeatSelection(): void {
    // Assicuriamoci che il codice del volo sia salvato
    localStorage.setItem('selectedFlightCode', this.flightData.flightCode);
    localStorage.setItem('selectedFlightId', this.flightData.id.toString());
    
    // Per i voli con scalo, salva i dati separatamente per ogni volo
    if (this.priceService.isStopoverFlight()) {
      const currentStep = this.priceService.getCurrentFlightStep();
      if (currentStep === 'first' || currentStep === 'second') {
        const priceStr = (this.manualSeatPrice ?? 0).toFixed(2);
        this.saveStopoverSeatSelection(currentStep, true, priceStr); // true = manuale
        console.log(`🎯 SEATS DEBUG - Volo con scalo ${currentStep}: selezione manuale salvata`);
      }
    } else {
      // Volo singolo (comportamento esistente)
      localStorage.setItem('isSeatsManuallySelected', 'true');
      localStorage.setItem('seatSelectionPrice', (this.manualSeatPrice ?? 0).toFixed(2));
      console.log('🎯 SEATS DEBUG - Volo singolo: selezione manuale salvata');
    }
    
    console.log('🎯 SEATS DEBUG - navigateToSeatSelection():');
    
    this.router.navigate(['/seats-selection']);
  }

  // Formatta prezzo manual seat o fallback
  getManualSeatPriceDisplay(): string {
    const p = this.manualSeatPrice ?? 0;
    return p.toFixed(2).replace('.', ',');
  }

  selectBestSeats(): void {
    // Salva il flightCode nel localStorage e l'ID del volo
    if (this.flightData) {
      localStorage.setItem('selectedFlightCode', this.flightData.flightCode);
      localStorage.setItem('selectedFlightId', this.flightData.id.toString());
    }
    
    // Per i voli con scalo, salva i dati separatamente per ogni volo
    if (this.priceService.isStopoverFlight()) {
      const currentStep = this.priceService.getCurrentFlightStep();
      if (currentStep === 'first' || currentStep === 'second') {
        this.saveStopoverSeatSelection(currentStep, false, '0.00'); // false = automatico (migliori)
        console.log(`🔄 SEATS DEBUG - Volo con scalo ${currentStep}: selezione automatica dei migliori salvata`);
      }
    } else {
      // Volo singolo (comportamento esistente)
      localStorage.setItem('isSeatsManuallySelected', 'false');
      localStorage.setItem('seatSelectionPrice', '0.00');
      console.log('🔄 SEATS DEBUG - Volo singolo: selezione automatica dei migliori salvata');
    }
    
    console.log('🔄 SEATS DEBUG - selectBestSeats():');
    
    // Redirect alla pagina di selezione posti
    this.router.navigate(['/seats-selection']);
  }
  
  // Ottiene il titolo da mostrare
  getPageTitle(): string {
    return this.priceService.getCurrentPageTitle();
  }

  // Verifica se è un volo con scalo
  isStopoverFlight(): boolean {
    return this.priceService.isStopoverFlight();
  }

  // Ottiene il passo corrente del volo con scalo
  getCurrentStepInfo(): string {
    if (!this.priceService.isStopoverFlight()) return '';
    
    const step = this.priceService.getCurrentFlightStep();
    switch (step) {
      case 'first':
        return 'Primo volo';
      case 'second':
        return 'Secondo volo';
      case 'completed':
        return 'Completato';
      default:
        return '';
    }
  }

  bookSeats(): void {
    // Salva il flightCode nel localStorage e l'ID del volo
    localStorage.setItem('selectedFlightCode', this.flightData.flightCode);
    localStorage.setItem('selectedFlightId', this.flightData.id.toString());
    
    // Imposta che i posti NON sono stati scelti manualmente (assegnazione automatica)
    localStorage.setItem('isSeatsManuallySelected', 'false');
    localStorage.setItem('seatSelectionPrice', '0.00');
    
    // Redirect alla pagina di prenotazione
    this.router.navigate(['/booking']);
  }
}
