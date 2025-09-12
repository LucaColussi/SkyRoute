import { Injectable } from '@angular/core';

export interface PriceBreakdown {
  basePrice: number;
  ticketClass: 'economy' | 'business' | 'first';
  seatsPrice: number;
  extrasPrice: number;
  totalPrice: number;
  passengerCount: number;
  isStopover?: boolean;
  firstFlightBreakdown?: PriceBreakdown;
  secondFlightBreakdown?: PriceBreakdown;
}

export interface SelectedFlight {
  id: number;
  flightCode: string;
  economyPrice: number;
  businessPrice: number;
  firstClassPrice: number;
  selectedClass: 'economy' | 'business' | 'first';
}

export interface StopoverFlightData {
  firstFlight: SelectedFlight;
  secondFlight: SelectedFlight;
  currentFlightStep: 'first' | 'second' | 'completed';
  firstFlightCompleted: boolean;
  secondFlightCompleted: boolean;
}

@Injectable({
  providedIn: 'root'
})
export class PriceService {
  private static readonly STORAGE_KEYS = {
    SELECTED_FLIGHT: 'selectedFlight',
    PRICE_BREAKDOWN: 'priceBreakdown',
    SELECTED_CLASS: 'selectedTicketClass',
    STOPOVER_DATA: 'stopoverFlightData',
    CURRENT_FLIGHT_STEP: 'currentFlightStep'
  };

  constructor() {}

  // Salva i dettagli del volo (con supporto per voli con scalo)
  saveSelectedFlight(flight: any, isSecondFlight: boolean = false): void {
    const selectedFlight: SelectedFlight = {
      id: flight.id,
      flightCode: flight.flightCode,
      economyPrice: flight.economyPrice,
      businessPrice: flight.businessPrice,
      firstClassPrice: flight.firstClassPrice,
      selectedClass: 'economy' // Default, verrà aggiornato in base ai posti selezionati
    };

    if (isSecondFlight) {
      // Se è il secondo volo di uno scalo, aggiorna i dati dello scalo
      const stopoverData = this.getStopoverData();
      if (stopoverData) {
        stopoverData.secondFlight = selectedFlight;
        this.saveStopoverData(stopoverData);
      }
    } else {
      // Volo singolo o primo volo dello scalo
      localStorage.setItem(PriceService.STORAGE_KEYS.SELECTED_FLIGHT, JSON.stringify(selectedFlight));
      localStorage.setItem('selectedFlightId', flight.id.toString());
      localStorage.setItem('selectedFlightCode', flight.flightCode);
    }

    // Non inizializziamo il breakdown qui, lo faremo quando vengono selezionati i posti
  }

  // Gestione voli con scalo
  initializeStopoverFlight(firstFlight: any, secondFlight: any): void {
    const stopoverData: StopoverFlightData = {
      firstFlight: {
        id: firstFlight.id,
        flightCode: firstFlight.flightCode,
        economyPrice: firstFlight.economyPrice,
        businessPrice: firstFlight.businessPrice,
        firstClassPrice: firstFlight.firstClassPrice,
        selectedClass: 'economy'
      },
      secondFlight: {
        id: secondFlight.id,
        flightCode: secondFlight.flightCode,
        economyPrice: secondFlight.economyPrice,
        businessPrice: secondFlight.businessPrice,
        firstClassPrice: secondFlight.firstClassPrice,
        selectedClass: 'economy'
      },
      currentFlightStep: 'first',
      firstFlightCompleted: false,
      secondFlightCompleted: false
    };

    this.saveStopoverData(stopoverData);
    
    // Imposta il primo volo come quello corrente
    this.setCurrentFlight('first');
    
    console.log('🛫 PRICE SERVICE - Inizializzato volo con scalo:', stopoverData);
  }

  // Inizializza il breakdown dei prezzi con parametri specifici
  initializePriceBreakdown(basePrice: number, ticketClass: 'economy' | 'business' | 'first', passengerCount: number): void {
    const breakdown: PriceBreakdown = {
      basePrice: basePrice,
      ticketClass: ticketClass,
      seatsPrice: 0, // Verrà aggiornato separatamente
      extrasPrice: 0,
      totalPrice: basePrice * passengerCount,
      passengerCount: passengerCount
    };

    console.log('💰 PRICE SERVICE - initializePriceBreakdown:', breakdown);
    
    // Se è un volo con scalo, salva il breakdown per il volo corrente
    if (this.isStopoverFlight()) {
      const currentStep = this.getCurrentFlightStep();
      if (currentStep !== 'completed') {
        this.saveFlightBreakdown(breakdown, currentStep);
        console.log(`💰 PRICE SERVICE - Breakdown salvato per volo ${currentStep}`);
      }
    } else {
      // Volo singolo
      this.savePriceBreakdown(breakdown);
    }
    
    // Salva anche la classe selezionata
    localStorage.setItem(PriceService.STORAGE_KEYS.SELECTED_CLASS, ticketClass);
  }

  // Inizializza il breakdown dei prezzi basato sui posti selezionati
  initializePriceBreakdownFromSeats(selectedSeats: any[]): void {
    const flight = this.getSelectedFlight();
    if (!flight || !selectedSeats || selectedSeats.length === 0) return;

    const passengerCount = this.getPassengerCount();

    // Calcola la somma dei prezzi base per ogni passeggero in base alla classe del posto selezionato
    const toClass = (c: string): 'economy' | 'business' | 'first' => {
      const lc = (c || '').toLowerCase();
      if (lc.includes('first')) return 'first';
      if (lc.includes('business')) return 'business';
      return 'economy';
    };

    const priceForSeatClass = (cls: 'economy' | 'business' | 'first'): number => {
      switch (cls) {
        case 'economy': return flight.economyPrice;
        case 'business': return flight.businessPrice;
        case 'first': return flight.firstClassPrice;
      }
    };

    const classes = selectedSeats.map(seat => toClass(seat.seatClass));
    const baseSum = classes.reduce((sum, cls) => sum + priceForSeatClass(cls), 0);

    // Classe rappresentativa: la più alta presente
    const representativeClass: 'economy' | 'business' | 'first' = classes.includes('first')
      ? 'first'
      : (classes.includes('business') ? 'business' : 'economy');

    const avgBasePrice = passengerCount > 0 ? baseSum / passengerCount : 0;

    // Prezzo selezione manuale posto (per passeggero) letto dal localStorage (impostato nella schermata seats)
    const storedSeatPrice = localStorage.getItem('seatSelectionPrice');
    const seatSelectionPrice = storedSeatPrice ? parseFloat(storedSeatPrice) : 0.00;
    const totalSeatsPrice = seatSelectionPrice * passengerCount;

    const breakdown: PriceBreakdown = {
      basePrice: avgBasePrice,
      ticketClass: representativeClass,
      seatsPrice: totalSeatsPrice,
      extrasPrice: 0,
      totalPrice: (avgBasePrice * passengerCount) + totalSeatsPrice,
      passengerCount: passengerCount
    };

    this.savePriceBreakdown(breakdown);
  }

  // Determina la classe in base ai posti selezionati
  private determineClassFromSeats(selectedSeats: any[]): 'economy' | 'business' | 'first' {
    // Se tutti i posti sono first class, restituisce first
    if (selectedSeats.every(seat => seat.seatClass === 'first')) {
      return 'first';
    }
    // Se tutti i posti sono business class, restituisce business  
    if (selectedSeats.every(seat => seat.seatClass === 'business')) {
      return 'business';
    }
    // Se ci sono posti misti o solo economy, restituisce la classe più alta
    const hasFirst = selectedSeats.some(seat => seat.seatClass === 'first');
    const hasBusiness = selectedSeats.some(seat => seat.seatClass === 'business');
    
    if (hasFirst) return 'first';
    if (hasBusiness) return 'business';
    return 'economy';
  }

  // Ottiene il prezzo base per la classe selezionata
  private getBasePriceForClass(flight: SelectedFlight, ticketClass: 'economy' | 'business' | 'first'): number {
    switch (ticketClass) {
      case 'economy':
        return flight.economyPrice;
      case 'business':
        return flight.businessPrice;
      case 'first':
        return flight.firstClassPrice;
      default:
        return flight.economyPrice;
    }
  }

  // Aggiorna il prezzo dei posti
  updateSeatsPrice(seatsPrice: number): void {
    if (this.isStopoverFlight()) {
      const currentStep = this.getCurrentFlightStep();
      if (currentStep !== 'completed') {
        const breakdown = this.getFlightBreakdown(currentStep);
        if (breakdown) {
          breakdown.seatsPrice = seatsPrice;
          breakdown.totalPrice = (breakdown.basePrice * breakdown.passengerCount) + breakdown.seatsPrice + breakdown.extrasPrice;
          this.saveFlightBreakdown(breakdown, currentStep);
        }
      }
    } else {
      const breakdown = this.getPriceBreakdown();
      if (breakdown) {
        breakdown.seatsPrice = seatsPrice;
        breakdown.totalPrice = (breakdown.basePrice * breakdown.passengerCount) + breakdown.seatsPrice + breakdown.extrasPrice;
        this.savePriceBreakdown(breakdown);
      }
    }
  }

  // Aggiorna il prezzo degli extra
  updateExtrasPrice(extrasPrice: number): void {
    if (this.isStopoverFlight()) {
      const currentStep = this.getCurrentFlightStep();
      if (currentStep !== 'completed') {
        const breakdown = this.getFlightBreakdown(currentStep);
        if (breakdown) {
          breakdown.extrasPrice = extrasPrice;
          breakdown.totalPrice = (breakdown.basePrice * breakdown.passengerCount) + breakdown.seatsPrice + breakdown.extrasPrice;
          this.saveFlightBreakdown(breakdown, currentStep);
        }
      }
    } else {
      const breakdown = this.getPriceBreakdown();
      if (breakdown) {
        breakdown.extrasPrice = extrasPrice;
        breakdown.totalPrice = (breakdown.basePrice * breakdown.passengerCount) + breakdown.seatsPrice + breakdown.extrasPrice;
        this.savePriceBreakdown(breakdown);
      }
    }
  }

  // Ottiene il breakdown corrente dei prezzi
  getPriceBreakdown(): PriceBreakdown | null {
    // Per voli con scalo, restituisce il breakdown combinato se entrambi i voli sono completati
    if (this.isStopoverFlight()) {
      const stopoverData = this.getStopoverData();
      if (stopoverData && stopoverData.currentFlightStep === 'completed') {
        return this.getStopoverPriceBreakdown();
      } else {
        // Restituisce il breakdown del volo corrente
        const currentStep = this.getCurrentFlightStep();
        if (currentStep !== 'completed') {
          return this.getFlightBreakdown(currentStep);
        }
      }
    }
    
    // Volo singolo
    const stored = localStorage.getItem(PriceService.STORAGE_KEYS.PRICE_BREAKDOWN);
    return stored ? JSON.parse(stored) : null;
  }

  // Salva il breakdown dei prezzi
  private savePriceBreakdown(breakdown: PriceBreakdown): void {
    localStorage.setItem(PriceService.STORAGE_KEYS.PRICE_BREAKDOWN, JSON.stringify(breakdown));
    // Mantieni compatibilità con il codice esistente
    localStorage.setItem('baseTicketPrice', breakdown.basePrice.toString());
    localStorage.setItem('seatsPrice', breakdown.seatsPrice.toString());
  }

  // Ottiene il volo selezionato
  getSelectedFlight(): SelectedFlight | null {
    const stored = localStorage.getItem(PriceService.STORAGE_KEYS.SELECTED_FLIGHT);
    return stored ? JSON.parse(stored) : null;
  }

  // Ottiene la classe selezionata
  getSelectedClass(): 'economy' | 'business' | 'first' {
    return localStorage.getItem(PriceService.STORAGE_KEYS.SELECTED_CLASS) as 'economy' | 'business' | 'first' || 'economy';
  }

  // Ottiene il numero di passeggeri
  private getPassengerCount(): number {
    const passengersString = localStorage.getItem('passengers');
    if (passengersString) {
      try {
        const passengers = JSON.parse(passengersString);
        return passengers.length;
      } catch (error) {
        console.error('Errore nel parsing dei passeggeri:', error);
      }
    }
    return 1; // Default
  }

  // Resetta tutti i dati di prezzo
  clearPriceData(): void {
    localStorage.removeItem(PriceService.STORAGE_KEYS.SELECTED_FLIGHT);
    localStorage.removeItem(PriceService.STORAGE_KEYS.PRICE_BREAKDOWN);
    localStorage.removeItem(PriceService.STORAGE_KEYS.SELECTED_CLASS);
    localStorage.removeItem(PriceService.STORAGE_KEYS.STOPOVER_DATA);
    localStorage.removeItem(PriceService.STORAGE_KEYS.CURRENT_FLIGHT_STEP);
    localStorage.removeItem('baseTicketPrice');
    localStorage.removeItem('seatsPrice');
  }

  // === METODI PER VOLI CON SCALO ===

  // Salva i dati del volo con scalo
  private saveStopoverData(data: StopoverFlightData): void {
    localStorage.setItem(PriceService.STORAGE_KEYS.STOPOVER_DATA, JSON.stringify(data));
  }

  // Ottiene i dati del volo con scalo
  getStopoverData(): StopoverFlightData | null {
    const stored = localStorage.getItem(PriceService.STORAGE_KEYS.STOPOVER_DATA);
    return stored ? JSON.parse(stored) : null;
  }

  // Verifica se stiamo gestendo un volo con scalo
  isStopoverFlight(): boolean {
    return this.getStopoverData() !== null;
  }

  // Imposta il volo corrente (first o second)
  setCurrentFlight(step: 'first' | 'second'): void {
    const stopoverData = this.getStopoverData();
    if (stopoverData) {
      stopoverData.currentFlightStep = step;
      this.saveStopoverData(stopoverData);
      
      // Aggiorna anche il localStorage per compatibilità
      const currentFlight = step === 'first' ? stopoverData.firstFlight : stopoverData.secondFlight;
      localStorage.setItem('selectedFlightId', currentFlight.id.toString());
      localStorage.setItem('selectedFlightCode', currentFlight.flightCode);
      
      console.log(`🛫 PRICE SERVICE - Impostato volo corrente: ${step}`, currentFlight);
    }
    localStorage.setItem(PriceService.STORAGE_KEYS.CURRENT_FLIGHT_STEP, step);
  }

  // Ottiene il volo corrente nel caso di scalo
  getCurrentFlight(): SelectedFlight | null {
    const stopoverData = this.getStopoverData();
    if (!stopoverData) {
      return this.getSelectedFlight(); // Volo singolo
    }
    
    return stopoverData.currentFlightStep === 'first' 
      ? stopoverData.firstFlight 
      : stopoverData.secondFlight;
  }

  // Ottiene lo step corrente del volo con scalo
  getCurrentFlightStep(): 'first' | 'second' | 'completed' {
    const stopoverData = this.getStopoverData();
    if (stopoverData) {
      return stopoverData.currentFlightStep;
    }
    
    // Fallback dal localStorage
    const step = localStorage.getItem(PriceService.STORAGE_KEYS.CURRENT_FLIGHT_STEP);
    return (step as 'first' | 'second' | 'completed') || 'first';
  }

  // Completa il primo volo e passa al secondo
  completeFirstFlight(): void {
    const stopoverData = this.getStopoverData();
    if (stopoverData) {
      stopoverData.firstFlightCompleted = true;
      stopoverData.currentFlightStep = 'second';
      this.saveStopoverData(stopoverData);
      this.setCurrentFlight('second');
      
      console.log('✅ PRICE SERVICE - Primo volo completato, passaggio al secondo volo');
    }
  }

  // Completa il secondo volo
  completeSecondFlight(): void {
    const stopoverData = this.getStopoverData();
    if (stopoverData) {
      stopoverData.secondFlightCompleted = true;
      stopoverData.currentFlightStep = 'completed';
      this.saveStopoverData(stopoverData);
      
      console.log('✅ PRICE SERVICE - Secondo volo completato, volo con scalo terminato');
    }
  }

  // Ottiene il breakdown combinato per voli con scalo
  getStopoverPriceBreakdown(): PriceBreakdown | null {
    const stopoverData = this.getStopoverData();
    if (!stopoverData) return null;

    // Crea un breakdown combinato
    const firstBreakdown = this.getFlightBreakdown('first');
    const secondBreakdown = this.getFlightBreakdown('second');

    if (!firstBreakdown || !secondBreakdown) return null;

    const combinedBreakdown: PriceBreakdown = {
      basePrice: firstBreakdown.basePrice + secondBreakdown.basePrice,
      ticketClass: firstBreakdown.ticketClass, // Usa la classe del primo volo come riferimento
      seatsPrice: firstBreakdown.seatsPrice + secondBreakdown.seatsPrice,
      extrasPrice: firstBreakdown.extrasPrice + secondBreakdown.extrasPrice,
      totalPrice: firstBreakdown.totalPrice + secondBreakdown.totalPrice,
      passengerCount: firstBreakdown.passengerCount,
      isStopover: true,
      firstFlightBreakdown: firstBreakdown,
      secondFlightBreakdown: secondBreakdown
    };

    return combinedBreakdown;
  }

  // Ottiene il breakdown di un volo specifico nello scalo
  private getFlightBreakdown(flightStep: 'first' | 'second'): PriceBreakdown | null {
    const key = `priceBreakdown_${flightStep}`;
    const stored = localStorage.getItem(key);
    return stored ? JSON.parse(stored) : null;
  }

  // Salva il breakdown di un volo specifico nello scalo
  private saveFlightBreakdown(breakdown: PriceBreakdown, flightStep: 'first' | 'second'): void {
    const key = `priceBreakdown_${flightStep}`;
    localStorage.setItem(key, JSON.stringify(breakdown));
  }

  // Calcola il prezzo totale fino ad ora (per display nelle pagine intermedie)
  getTotalPriceUpToNow(): number {
    if (this.isStopoverFlight()) {
      const stopoverData = this.getStopoverData();
      if (!stopoverData) return 0;

      let total = 0;
      
      // Aggiungi il primo volo se completato
      if (stopoverData.firstFlightCompleted) {
        const firstBreakdown = this.getFlightBreakdown('first');
        if (firstBreakdown) total += firstBreakdown.totalPrice;
      }
      
      // Aggiungi il secondo volo se completato
      if (stopoverData.secondFlightCompleted) {
        const secondBreakdown = this.getFlightBreakdown('second');
        if (secondBreakdown) total += secondBreakdown.totalPrice;
      }
      
      // Se nessuno dei due è completato, restituisce il prezzo del volo corrente
      if (!stopoverData.firstFlightCompleted && !stopoverData.secondFlightCompleted) {
        const currentStep = stopoverData.currentFlightStep;
        if (currentStep !== 'completed') {
          const currentBreakdown = this.getFlightBreakdown(currentStep);
          if (currentBreakdown) total = currentBreakdown.totalPrice;
        }
      }
      
      return total;
    }
    
    // Volo singolo
    const breakdown = this.getPriceBreakdown();
    return breakdown ? breakdown.totalPrice : 0;
  }

  // Ottiene una stringa formattata del breakdown per il display
  getFormattedPriceBreakdown(): string {
    if (this.isStopoverFlight()) {
      return this.getFormattedStopoverBreakdown();
    }
    
    const breakdown = this.getPriceBreakdown();
    if (!breakdown) return '';

    const basePriceTotal = breakdown.basePrice * breakdown.passengerCount;
    let result = `Biglietti ${breakdown.ticketClass} (${breakdown.passengerCount}): €${basePriceTotal.toFixed(2)}`;
    
    if (breakdown.seatsPrice > 0) {
      result += `\nSelezione posti: €${breakdown.seatsPrice.toFixed(2)}`;
    }
    
    if (breakdown.extrasPrice > 0) {
      result += `\nExtra: €${breakdown.extrasPrice.toFixed(2)}`;
    }
    
    result += `\nTotale: €${breakdown.totalPrice.toFixed(2)}`;
    
    return result;
  }

  // Ottiene una stringa formattata per voli con scalo
  private getFormattedStopoverBreakdown(): string {
    const stopoverBreakdown = this.getStopoverPriceBreakdown();
    if (!stopoverBreakdown) return '';

    let result = `Volo con scalo (${stopoverBreakdown.passengerCount} passeggeri)\n`;
    
    if (stopoverBreakdown.firstFlightBreakdown) {
      result += `\nPrimo volo:\n`;
      result += `  Biglietti ${stopoverBreakdown.firstFlightBreakdown.ticketClass}: €${(stopoverBreakdown.firstFlightBreakdown.basePrice * stopoverBreakdown.firstFlightBreakdown.passengerCount).toFixed(2)}\n`;
      if (stopoverBreakdown.firstFlightBreakdown.seatsPrice > 0) {
        result += `  Selezione posti: €${stopoverBreakdown.firstFlightBreakdown.seatsPrice.toFixed(2)}\n`;
      }
      if (stopoverBreakdown.firstFlightBreakdown.extrasPrice > 0) {
        result += `  Extra: €${stopoverBreakdown.firstFlightBreakdown.extrasPrice.toFixed(2)}\n`;
      }
      result += `  Subtotale primo volo: €${stopoverBreakdown.firstFlightBreakdown.totalPrice.toFixed(2)}\n`;
    }
    
    if (stopoverBreakdown.secondFlightBreakdown) {
      result += `\nSecondo volo:\n`;
      result += `  Biglietti ${stopoverBreakdown.secondFlightBreakdown.ticketClass}: €${(stopoverBreakdown.secondFlightBreakdown.basePrice * stopoverBreakdown.secondFlightBreakdown.passengerCount).toFixed(2)}\n`;
      if (stopoverBreakdown.secondFlightBreakdown.seatsPrice > 0) {
        result += `  Selezione posti: €${stopoverBreakdown.secondFlightBreakdown.seatsPrice.toFixed(2)}\n`;
      }
      if (stopoverBreakdown.secondFlightBreakdown.extrasPrice > 0) {
        result += `  Extra: €${stopoverBreakdown.secondFlightBreakdown.extrasPrice.toFixed(2)}\n`;
      }
      result += `  Subtotale secondo volo: €${stopoverBreakdown.secondFlightBreakdown.totalPrice.toFixed(2)}\n`;
    }
    
    result += `\nTotale complessivo: €${stopoverBreakdown.totalPrice.toFixed(2)}`;
    
    return result;
  }

  // === METODI DI UTILITÀ PER NAVIGAZIONE ===

  // Verifica se è possibile procedere al prossimo step
  canProceedToNextStep(): boolean {
    if (!this.isStopoverFlight()) return true;
    
    const stopoverData = this.getStopoverData();
    if (!stopoverData) return false;
    
    const currentStep = stopoverData.currentFlightStep;
    
    if (currentStep === 'first') {
      return true; // Si può sempre procedere dal primo volo
    } else if (currentStep === 'second') {
      return stopoverData.firstFlightCompleted; // Si può procedere al secondo solo se il primo è completato
    }
    
    return false;
  }

  // Ottiene l'URL della prossima pagina basato sullo stato corrente
  getNextPageUrl(): string {
    if (!this.isStopoverFlight()) {
      return '/payment'; // Volo singolo va diretto al pagamento
    }
    
    const stopoverData = this.getStopoverData();
    if (!stopoverData) return '/payment';
    
    switch (stopoverData.currentFlightStep) {
      case 'first':
        if (!stopoverData.firstFlightCompleted) {
          return '/seats'; // Selezione posti primo volo
        }
        // Se il primo volo è completato, vai al secondo
        return '/seats';
      case 'second':
        if (!stopoverData.secondFlightCompleted) {
          return '/seats'; // Selezione posti secondo volo
        }
        return '/payment'; // Entrambi i voli completati
      case 'completed':
        return '/payment';
      default:
        return '/payment';
    }
  }

  // Ottiene il titolo da mostrare nella pagina corrente
  getCurrentPageTitle(): string {
    if (!this.isStopoverFlight()) {
      return 'Seleziona i tuoi servizi';
    }
    
    const stopoverData = this.getStopoverData();
    if (!stopoverData) return 'Seleziona i tuoi servizi';
    
    switch (stopoverData.currentFlightStep) {
      case 'first':
        return 'Primo volo - Seleziona posti e servizi';
      case 'second':
        return 'Secondo volo - Seleziona posti e servizi';
      case 'completed':
        return 'Riepilogo volo con scalo';
      default:
        return 'Seleziona i tuoi servizi';
    }
  }
}
