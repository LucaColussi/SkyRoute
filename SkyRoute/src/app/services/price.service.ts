import { Injectable } from '@angular/core';

export interface PriceBreakdown {
  basePrice: number;
  ticketClass: 'economy' | 'business' | 'first';
  seatsPrice: number;
  extrasPrice: number;
  totalPrice: number;
  passengerCount: number;
}

export interface SelectedFlight {
  id: number;
  flightCode: string;
  economyPrice: number;
  businessPrice: number;
  firstClassPrice: number;
  selectedClass: 'economy' | 'business' | 'first';
}

@Injectable({
  providedIn: 'root'
})
export class PriceService {
  private static readonly STORAGE_KEYS = {
    SELECTED_FLIGHT: 'selectedFlight',
    PRICE_BREAKDOWN: 'priceBreakdown',
    SELECTED_CLASS: 'selectedTicketClass'
  };

  constructor() {}

  // Salva i dettagli del volo
  saveSelectedFlight(flight: any): void {
    const selectedFlight: SelectedFlight = {
      id: flight.id,
      flightCode: flight.flightCode,
      economyPrice: flight.economyPrice,
      businessPrice: flight.businessPrice,
      firstClassPrice: flight.firstClassPrice,
      selectedClass: 'economy' // Default, verrà aggiornato in base ai posti selezionati
    };

    localStorage.setItem(PriceService.STORAGE_KEYS.SELECTED_FLIGHT, JSON.stringify(selectedFlight));
    localStorage.setItem('selectedFlightId', flight.id.toString());
    localStorage.setItem('selectedFlightCode', flight.flightCode);

    // Non inizializziamo il breakdown qui, lo faremo quando vengono selezionati i posti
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
    this.savePriceBreakdown(breakdown);
    
    // Salva anche la classe selezionata
    localStorage.setItem(PriceService.STORAGE_KEYS.SELECTED_CLASS, ticketClass);
  }

  // Inizializza il breakdown dei prezzi basato sui posti selezionati
  initializePriceBreakdownFromSeats(selectedSeats: any[]): void {
    const flight = this.getSelectedFlight();
    if (!flight) return;

    // Determina la classe in base ai posti selezionati
    const selectedClass = this.determineClassFromSeats(selectedSeats);
    
    // Aggiorna la classe selezionata nel volo
    flight.selectedClass = selectedClass;
    localStorage.setItem(PriceService.STORAGE_KEYS.SELECTED_FLIGHT, JSON.stringify(flight));
    localStorage.setItem(PriceService.STORAGE_KEYS.SELECTED_CLASS, selectedClass);

    const passengerCount = this.getPassengerCount();
    const basePrice = this.getBasePriceForClass(flight, selectedClass);
    
    // Il prezzo "selezione posti" è solo il costo aggiuntivo per la selezione manuale
    // Non il prezzo completo della classe (che è già incluso in basePrice)
    const seatSelectionPrice = 15.00; // Costo fisso per la selezione manuale del posto
    const totalSeatsPrice = seatSelectionPrice * passengerCount;

    const breakdown: PriceBreakdown = {
      basePrice: basePrice,
      ticketClass: selectedClass,
      seatsPrice: totalSeatsPrice,
      extrasPrice: 0,
      totalPrice: (basePrice * passengerCount) + totalSeatsPrice,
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
    const breakdown = this.getPriceBreakdown();
    if (breakdown) {
      breakdown.seatsPrice = seatsPrice;
      breakdown.totalPrice = (breakdown.basePrice * breakdown.passengerCount) + breakdown.seatsPrice + breakdown.extrasPrice;
      this.savePriceBreakdown(breakdown);
    }
  }

  // Aggiorna il prezzo degli extra
  updateExtrasPrice(extrasPrice: number): void {
    const breakdown = this.getPriceBreakdown();
    if (breakdown) {
      breakdown.extrasPrice = extrasPrice;
      breakdown.totalPrice = (breakdown.basePrice * breakdown.passengerCount) + breakdown.seatsPrice + breakdown.extrasPrice;
      this.savePriceBreakdown(breakdown);
    }
  }

  // Ottiene il breakdown corrente dei prezzi
  getPriceBreakdown(): PriceBreakdown | null {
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
    localStorage.removeItem('baseTicketPrice');
    localStorage.removeItem('seatsPrice');
  }

  // Calcola il prezzo totale fino ad ora (per display nelle pagine intermedie)
  getTotalPriceUpToNow(): number {
    const breakdown = this.getPriceBreakdown();
    return breakdown ? breakdown.totalPrice : 0;
  }

  // Ottiene una stringa formattata del breakdown per il display
  getFormattedPriceBreakdown(): string {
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
}
