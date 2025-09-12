import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { FormsModule } from '@angular/forms';
import { PriceService } from '../services/price.service';

interface Passenger {
  type: string; // Tipo di passeggero (Adulto, Bambino, Neonato)
  ticketClass: string; // Classe del biglietto (Economy, Business, First Class)
  index: number;
  salutation: string;
  firstName: string;
  lastName: string;
  assignedSeatId?: number;
  selectedExtras: {
    [key: string]: boolean;
  };
}

interface Extra {
  id: number;
  name: string;
  description: string;
  type: string;
  price: number;
  airportType?: 'departure' | 'arrival'; // Tipo di aeroporto (partenza o arrivo)
}

@Component({
  selector: 'app-luggages',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    FormsModule
  ],
  templateUrl: './luggages.component.html',
  styleUrls: ['./luggages.component.css'],
})
export class LuggagesComponent implements OnInit {
  // Passeggeri recuperati dal localStorage
  passengers: Passenger[] = [];
  // Passeggero attualmente selezionato
  selectedPassengerId: number = 1;
  
  // Extra della compagnia aerea
  airlineExtras: Extra[] = [];
  // Extra dell'aeroporto
  airportExtras: Extra[] = [];
  
  // Informazioni volo
  flightData = {
    airlineName: 'Ryanair Airlines',
    departureCity: 'Roma',
    arrivalCity: 'Parigi',
    departureTime: '5 Maggio 2025',
    arrivalTime: '10 Maggio 2025',
    flightCode: '',
    flightId: 0,
    departureAirportId: 1, // ID predefinito, dovrebbe essere recuperato dalle API
    arrivalAirportId: 2     // ID predefinito, dovrebbe essere recuperato dalle API
  };
  
  loading = true;
  error: string | null = null;
  
  // Prezzo totale
  totalPrice: number = 0;
  // Gestione visualizzazione selezione manuale come "extra" nel riepilogo
  private isManualSelectedCache: boolean | null = null;
  private manualSeatUnitPriceCache: number | null = null;

  constructor(
    private http: HttpClient,
    private router: Router,
    private priceService: PriceService
  ) {}

  ngOnInit(): void {
    // Pulisci eventuali cache di extra da sessioni precedenti
    try {
      localStorage.removeItem('airlineExtras');
      localStorage.removeItem('airportExtras');
    } catch {}

    // Pulisce i dati di stopover se non stiamo gestendo un volo con scalo valido
    this.checkAndCleanStopoverData();
    
    this.loadPassengersFromLocalStorage();
    
    // Recupera i dati del volo (che caricherà anche gli extra degli aeroporti)
    this.loadFlightData();
    
    // Inizializza il prezzo base in base alla classe selezionata
    this.initializeBasePricing();
    
    // Recupera gli extra della compagnia aerea
    this.loadAirlineExtras();
  }
  
  // Nuova funzione per inizializzare il prezzo base
  initializeBasePricing(): void {
    if (this.passengers.length === 0) {
      return;
    }

    const flightId = localStorage.getItem('selectedFlightId');
    if (!flightId) {
      return;
    }

    this.http.get<any>(`${environment.apiUrl}/public/flights/id/${parseInt(flightId)}`).subscribe({
      next: (flight) => {
        // Mappa helper per normalizzare la classe
        const normalize = (cls: string | undefined): 'economy' | 'business' | 'first' => {
          const c = (cls || 'economy').toLowerCase();
          if (c.includes('first')) return 'first';
          if (c.includes('business')) return 'business';
          return 'economy';
        };

        // Prezzo per classe dal volo
        const priceByClass = (cls: 'economy' | 'business' | 'first') => {
          switch (cls) {
            case 'economy': return flight.economyPrice || 0;
            case 'business': return flight.businessPrice || 0;
            case 'first': return flight.firstClassPrice || 0;
          }
        };

        // Somma dinamica per passeggero
        const perPassengerPrices = this.passengers.map(p => priceByClass(normalize(p.ticketClass)));
        const baseSum = perPassengerPrices.reduce((a, b) => a + b, 0);
        const count = this.passengers.length;

        // Classe rappresentativa per il label (la più alta presente)
        const hasFirst = this.passengers.some(p => normalize(p.ticketClass) === 'first');
        const hasBusiness = this.passengers.some(p => normalize(p.ticketClass) === 'business');
        const representativeClass: 'economy' | 'business' | 'first' = hasFirst ? 'first' : (hasBusiness ? 'business' : 'economy');

        const avgBasePrice = count > 0 ? baseSum / count : 0;

        console.log('💰 LUGGAGES DEBUG - initializeBasePricing() dinamico:');
        console.log('💰 Somma base per passeggeri:', baseSum);
        console.log('💰 Conteggio passeggeri:', count);
        console.log('💰 Prezzo medio base:', avgBasePrice);
        console.log('💰 Classe rappresentativa:', representativeClass);

        // Inizializza il breakdown con prezzo medio così che basePrice*passengerCount = baseSum
        this.priceService.initializePriceBreakdown(
          avgBasePrice,
          representativeClass,
          count
        );
  // Applica il prezzo dei posti SOLO dopo aver creato il breakdown
  this.handleSeatPricing();
  // Ora calcola il totale completo
  this.calculateTotalPrice();
      },
      error: (err) => {
        console.error('Errore nel caricamento del volo per i prezzi:', err);
        // Fallback: considera tutti economy
        const count = this.passengers.length;
        const base = 99.99;
        this.priceService.initializePriceBreakdown(base, 'economy', count);
  // Applica comunque il costo posti dopo il fallback
  this.handleSeatPricing();
  this.calculateTotalPrice();
      }
    });
  }
  
  // Nuova funzione per gestire il prezzo dei posti
  handleSeatPricing(): void {
    const isSeatsManuallySelected = localStorage.getItem('isSeatsManuallySelected') === 'true';
    const seatSelectionPrice = parseFloat(localStorage.getItem('seatSelectionPrice') || '0');
    // Cache per uso in riepilogo per-passeggero
    this.isManualSelectedCache = isSeatsManuallySelected;
    this.manualSeatUnitPriceCache = seatSelectionPrice;
    
    console.log('💰 LUGGAGES DEBUG - handleSeatPricing():');
    console.log('💰 LUGGAGES DEBUG - isSeatsManuallySelected:', isSeatsManuallySelected);
    console.log('💰 LUGGAGES DEBUG - seatSelectionPrice:', seatSelectionPrice);
    
    if (isSeatsManuallySelected && seatSelectionPrice > 0) {
      // Selezione manuale con costo
      console.log('💰 LUGGAGES DEBUG - Applicando costo selezione manuale:', seatSelectionPrice * this.passengers.length);
      this.priceService.updateSeatsPrice(seatSelectionPrice * this.passengers.length);
    } else {
      // Selezione automatica o gratuita
      console.log('💰 LUGGAGES DEBUG - Azzerando costo posti (selezione automatica)');
      this.priceService.updateSeatsPrice(0);
    }
  }
  
  checkAndCleanStopoverData(): void {
    // Controlla se stiamo gestendo un volo singolo normale
    // Se non ci sono parametri di query che indicano uno stopover valido,
    // pulisci i dati residui di stopover dal localStorage
    const currentUrl = this.router.url;
    const hasStopoverParams = currentUrl.includes('firstFlightId') && currentUrl.includes('secondFlightId');
    
    if (!hasStopoverParams) {
      // Non stiamo gestendo uno stopover valido, pulisci i dati residui
      console.log('🧹 LUGGAGES DEBUG - Pulisco dati stopover residui per volo singolo');
      localStorage.removeItem('stopoverFlightData'); // Chiave utilizzata dal PriceService
      localStorage.removeItem('stopoverBookingData'); 
      localStorage.removeItem('stopoverData');
      localStorage.removeItem('currentFlightStep');
      localStorage.removeItem('firstFlightSeats');
      localStorage.removeItem('secondFlightSeats');
      
      // Verifica la consistenza dei dati del volo
      const currentFlightId = localStorage.getItem('selectedFlightId');
      const selectedFlight = localStorage.getItem('selectedFlight');
      
      if (selectedFlight && currentFlightId) {
        try {
          const flightData = JSON.parse(selectedFlight);
          if (flightData.id && flightData.id.toString() !== currentFlightId) {
            console.log('🔄 LUGGAGES DEBUG - Correggendo ID volo inconsistente:', {
              oldId: currentFlightId,
              correctId: flightData.id,
              flightCode: flightData.flightCode
            });
            
            // Ripristina l'ID e il codice corretti
            localStorage.setItem('selectedFlightId', flightData.id.toString());
            localStorage.setItem('selectedFlightCode', flightData.flightCode);
          }
        } catch (error) {
          console.error('Errore nel parsing dei dati del volo selezionato:', error);
        }
      }
    } else {
      console.log('🔄 LUGGAGES DEBUG - Volo con scalo rilevato, mantengo dati stopover');
    }
  }
  
  loadPassengersFromLocalStorage(): void {
    const passengersString = localStorage.getItem('passengers');
    if (passengersString) {
      try {
        const passengersData = JSON.parse(passengersString);
        
        // Aggiungiamo il campo ticketClass (sarà stato impostato dalla selezione posti) e selectedExtras a ciascun passeggero
        this.passengers = passengersData.map((p: any) => ({
          ...p,
          ticketClass: p.ticketClass || 'Economy', // Default se manca (per passeggeri senza posto selezionato)
          selectedExtras: p.selectedExtras || {}
        }));
        
        if (this.passengers.length > 0) {
          this.selectedPassengerId = this.passengers[0].index;
        }
      } catch (error) {
        console.error('Errore nel parsing dei passeggeri:', error);
        this.error = 'Errore nel recupero dei dati dei passeggeri';
      }
    } else {
      this.error = 'Nessun passeggero trovato. Tornare alla pagina precedente.';
    }
  }
  
  loadFlightData(): void {
    const flightId = localStorage.getItem('selectedFlightId');
    const flightCode = localStorage.getItem('selectedFlightCode');

    // Se ID/codice mancanti o incoerenti, prova a ripristinare da selectedFlight
    if (!flightId || !flightCode) {
      const selectedFlight = localStorage.getItem('selectedFlight');
      if (selectedFlight) {
        try {
          const f = JSON.parse(selectedFlight);
          if (f?.id && f?.flightCode) {
            localStorage.setItem('selectedFlightId', String(f.id));
            localStorage.setItem('selectedFlightCode', f.flightCode);
          }
        } catch {}
      }
    }
    
    const finalFlightId = parseInt(localStorage.getItem('selectedFlightId') || '0', 10);

    if (finalFlightId > 0) {
      this.flightData.flightId = finalFlightId;
    }
    
    const finalFlightCode = localStorage.getItem('selectedFlightCode') || '';
    if (finalFlightCode) {
      this.flightData.flightCode = finalFlightCode;
      
      // Carica i dettagli completi del volo (route, prezzi aggiornati)
      this.http.get<any>(`${environment.apiUrl}/public/flights/id/${this.flightData.flightId}`).subscribe({
        next: (flight) => {
          console.log('Dettagli volo caricati:', flight);
          
          // Aggiorna i dati del volo con le informazioni reali
          if (flight.route) {
            this.flightData.departureAirportId = flight.route.departureAirport || 1;
            this.flightData.arrivalAirportId = flight.route.arrivalAirport || 2;
            
            if (flight.route.departureCityName) {
              this.flightData.departureCity = flight.route.departureCityName;
            } else if (flight.departureCity) {
              this.flightData.departureCity = flight.departureCity;
            }
            if (flight.route.arrivalCityName) {
              this.flightData.arrivalCity = flight.route.arrivalCityName;
            } else if (flight.arrivalCity) {
              this.flightData.arrivalCity = flight.arrivalCity;
            }
          } else {
            // Fallback a campi piani
            if (flight.departureCity) this.flightData.departureCity = flight.departureCity;
            if (flight.arrivalCity) this.flightData.arrivalCity = flight.arrivalCity;
          }
          
          if (flight.airline?.name) this.flightData.airlineName = flight.airline.name;
          if (flight.flightCode) this.flightData.flightCode = flight.flightCode;
          if (flight.id) this.flightData.flightId = flight.id;
          
          // Dopo aver caricato i dati del volo, carica gli extra degli aeroporti
          this.loadAirportExtras();
        },
        error: (err) => {
          console.error('Errore nel caricamento dei dettagli del volo:', err);
          // Usa valori di default e continua comunque
          this.loadAirportExtras();
        }
      });
    }
  }
  
  loadAirlineExtras(): void {
    // Carica gli extra disponibili per il volo specifico
    const flightCode = localStorage.getItem('selectedFlightCode');
    
    console.log('🔧 LUGGAGES DEBUG - loadAirlineExtras():');
    console.log('🔧 LUGGAGES DEBUG - flightCode dal localStorage:', flightCode);
    
    if (!flightCode) {
      console.error('Codice volo non trovato nel localStorage');
      this.error = 'Errore: codice volo non disponibile';
      return;
    }
    
    const url = `${environment.apiUrl}/public/flights/${flightCode}/extras`;
    console.log('🔧 LUGGAGES DEBUG - URL chiamata API:', url);
    
    this.http.get<{flightExtras: Extra[]}>(`${environment.apiUrl}/public/flights/${flightCode}/extras`).subscribe({
      next: (response) => {
        console.log('🔧 LUGGAGES DEBUG - Risposta completa API:', response);
        console.log('🔧 LUGGAGES DEBUG - Extra ricevuti:', response.flightExtras);
        
        // Filtra l'extra speciale "Selezione posto manuale" dalla lista disponibile in /luggages
        this.airlineExtras = (response.flightExtras || []).filter(e => e.name !== 'Selezione posto manuale');
        
        // Log dettagliato di ogni extra
        this.airlineExtras.forEach((extra, index) => {
          console.log(`🔧 LUGGAGES DEBUG - Extra ${index + 1}:`, {
            id: extra.id,
            name: extra.name,
            price: extra.price,
            type: extra.type,
            description: extra.description
          });
        });
        
        console.log('🔧 LUGGAGES DEBUG - airlineExtras array dopo assegnazione:', this.airlineExtras);
      },
      error: (err) => {
        console.error('🔧 LUGGAGES DEBUG - Errore nel caricamento degli extra della compagnia aerea:', err);
        console.error('🔧 LUGGAGES DEBUG - Status dell\'errore:', err.status);
        console.error('🔧 LUGGAGES DEBUG - Messaggio dell\'errore:', err.message);
        this.error = 'Errore nel caricamento degli extra della compagnia aerea';
      },
      complete: () => {
        console.log('🔧 LUGGAGES DEBUG - Chiamata API completata');
        this.loading = false;
      }
    });
  }
  
  loadAirportExtras(): void {
    console.log('🏢 LUGGAGES DEBUG - loadAirportExtras() iniziato');
    console.log('🏢 LUGGAGES DEBUG - departureAirportId:', this.flightData.departureAirportId);
    console.log('🏢 LUGGAGES DEBUG - arrivalAirportId:', this.flightData.arrivalAirportId);
    
    // Per l'aeroporto di partenza
    const departureUrl = `${environment.apiUrl}/airports/${this.flightData.departureAirportId}/extras`;
    console.log('🏢 LUGGAGES DEBUG - URL aeroporto partenza:', departureUrl);
    
    this.http.get<Extra[]>(`${environment.apiUrl}/airports/${this.flightData.departureAirportId}/extras`).subscribe({
      next: (response) => {
        console.log('🏢 LUGGAGES DEBUG - Risposta aeroporto partenza:', response);
        
        // Aggiungiamo un tag per identificare gli extra dell'aeroporto di partenza
        const departureExtras = response.map(extra => ({
          ...extra,
          airportType: 'departure' as const
        }));
        
        this.airportExtras = [...this.airportExtras, ...departureExtras];
        console.log('🏢 LUGGAGES DEBUG - Extra aeroporto partenza aggiunti:', departureExtras);
        console.log('🏢 LUGGAGES DEBUG - airportExtras dopo partenza:', this.airportExtras);
      },
      error: (err) => {
        console.error('🏢 LUGGAGES DEBUG - Errore aeroporto partenza:', err);
        this.error = 'Errore nel caricamento degli extra dell\'aeroporto di partenza';
      }
    });
    
    // Per l'aeroporto di arrivo
    const arrivalUrl = `${environment.apiUrl}/airports/${this.flightData.arrivalAirportId}/extras`;
    console.log('🏢 LUGGAGES DEBUG - URL aeroporto arrivo:', arrivalUrl);
    
    this.http.get<Extra[]>(`${environment.apiUrl}/airports/${this.flightData.arrivalAirportId}/extras`).subscribe({
      next: (response) => {
        console.log('🏢 LUGGAGES DEBUG - Risposta aeroporto arrivo:', response);
        
        // Aggiungiamo un tag per identificare gli extra dell'aeroporto di arrivo
        const arrivalExtras = response.map(extra => ({
          ...extra,
          airportType: 'arrival' as const
        }));
        
        this.airportExtras = [...this.airportExtras, ...arrivalExtras];
        console.log('🏢 LUGGAGES DEBUG - Extra aeroporto arrivo aggiunti:', arrivalExtras);
        console.log('🏢 LUGGAGES DEBUG - airportExtras finale:', this.airportExtras);
      },
      error: (err) => {
        console.error('🏢 LUGGAGES DEBUG - Errore aeroporto arrivo:', err);
        this.error = 'Errore nel caricamento degli extra dell\'aeroporto di arrivo';
      },
      complete: () => {
        console.log('🏢 LUGGAGES DEBUG - Caricamento aeroporti completato');
        this.loading = false;
      }
    });
  }

  // Seleziona un passeggero
  selectPassenger(passengerId: number): void {
    this.selectedPassengerId = passengerId;
  }
  
  // Ottieni il passeggero correntemente selezionato
  get currentPassenger(): Passenger | undefined {
    return this.passengers.find(p => p.index === this.selectedPassengerId);
  }
  
  // Controlla se un extra è selezionato per il passeggero corrente
  isExtraSelected(extraId: number): boolean {
    const passenger = this.currentPassenger;
    if (!passenger) return false;
    
    return !!passenger.selectedExtras[extraId];
  }
  
  // Seleziona/deseleziona un extra per il passeggero corrente
  toggleExtra(extraId: number): void {
    console.log(`🎯 LUGGAGES DEBUG - toggleExtra(${extraId}) chiamato`);
    
    const passenger = this.currentPassenger;
    if (!passenger) {
      console.error('🎯 LUGGAGES DEBUG - Nessun passeggero selezionato');
      return;
    }
    
    console.log(`🎯 LUGGAGES DEBUG - Passeggero corrente:`, passenger);
    
    // Se non esiste l'oggetto selectedExtras, crealo
    if (!passenger.selectedExtras) {
      passenger.selectedExtras = {};
    }
    
    console.log(`🎯 LUGGAGES DEBUG - Extra selezionati prima del toggle:`, passenger.selectedExtras);
    
    // Toggle della selezione
    passenger.selectedExtras[extraId] = !passenger.selectedExtras[extraId];
    
    console.log(`🎯 LUGGAGES DEBUG - Extra selezionati dopo il toggle:`, passenger.selectedExtras);
    console.log(`🎯 LUGGAGES DEBUG - Extra ${extraId} ora è: ${passenger.selectedExtras[extraId] ? 'SELEZIONATO' : 'DESELEZIONATO'}`);
    
    // Aggiorniamo il localStorage
    this.savePassengersToLocalStorage();
    
    // Ricalcoliamo il prezzo totale
    console.log(`🎯 LUGGAGES DEBUG - Ricalcolando prezzo totale...`);
    this.calculateTotalPrice();
  }
  
  // Calcola il prezzo totale
  calculateTotalPrice(): void {
    console.log('💰 LUGGAGES DEBUG - calculateTotalPrice() iniziato');
    console.log('💰 LUGGAGES DEBUG - airlineExtras disponibili:', this.airlineExtras);
    console.log('💰 LUGGAGES DEBUG - airportExtras disponibili:', this.airportExtras);
    
    let extrasTotal = 0;
    
    // Calcola il prezzo degli extra selezionati per ogni passeggero
    for (const passenger of this.passengers) {
      console.log(`💰 LUGGAGES DEBUG - Calcolando per passeggero ${passenger.index}:`, passenger);
      console.log(`💰 LUGGAGES DEBUG - Extra selezionati per passeggero ${passenger.index}:`, passenger.selectedExtras);
      
      if (passenger.selectedExtras) {
        for (const extraId in passenger.selectedExtras) {
          if (passenger.selectedExtras[extraId]) {
            console.log(`💰 LUGGAGES DEBUG - Extra ID ${extraId} è selezionato per passeggero ${passenger.index}`);
            
            // Cerchiamo l'extra corrispondente
            const airlineExtra = this.airlineExtras.find(e => e.id === parseInt(extraId));
            const airportExtra = this.airportExtras.find(e => e.id === parseInt(extraId));
            
            console.log(`💰 LUGGAGES DEBUG - Cercando extra ID ${extraId}:`);
            console.log(`💰 LUGGAGES DEBUG - - airlineExtra trovato:`, airlineExtra);
            console.log(`💰 LUGGAGES DEBUG - - airportExtra trovato:`, airportExtra);
            
            if (airlineExtra) {
              console.log(`💰 LUGGAGES DEBUG - Aggiungendo prezzo airline extra: €${airlineExtra.price}`);
              extrasTotal += airlineExtra.price;
            } else if (airportExtra) {
              console.log(`💰 LUGGAGES DEBUG - Aggiungendo prezzo airport extra: €${airportExtra.price}`);
              extrasTotal += airportExtra.price;
            } else {
              console.error(`💰 LUGGAGES DEBUG - ERRORE: Extra ID ${extraId} non trovato in nessuna lista!`);
            }
          }
        }
      }
    }
    
    console.log(`💰 LUGGAGES DEBUG - Totale extra calcolato: €${extrasTotal}`);
    
    // Aggiorna il prezzo degli extra nel servizio
    this.priceService.updateExtrasPrice(extrasTotal);
    
    // Calcola il totale in modo robusto: base + seats + extras
    const breakdown = this.priceService.getPriceBreakdown();
    const seats = this.getSeatsPrice();
    if (breakdown) {
      const baseTotal = breakdown.basePrice * breakdown.passengerCount;
      this.totalPrice = baseTotal + seats + extrasTotal;
      console.log('💰 LUGGAGES DEBUG - Totale (da breakdown):', { baseTotal, seats, extrasTotal, total: this.totalPrice });
    } else {
      // Fallback compatibilità
      const passengerCount = this.passengers.length;
      const base = parseFloat(this.getBaseTicketsTotal());
      this.totalPrice = base + seats + extrasTotal;
      console.log('💰 LUGGAGES DEBUG - Totale (fallback):', { base, seats, extrasTotal, total: this.totalPrice });
    }
    
    console.log(`💰 LUGGAGES DEBUG - Prezzo totale finale: €${this.totalPrice}`);
    console.log(`💰 LUGGAGES DEBUG - Breakdown prezzi:`, this.priceService.getPriceBreakdown());
  }
  
  // Salva i passeggeri nel localStorage
  savePassengersToLocalStorage(): void {
    localStorage.setItem('passengers', JSON.stringify(this.passengers));
  }
  
  // Continua al prossimo passo
  continue(): void {
    console.log('📤 LUGGAGES DEBUG - continue() chiamato');
    console.log('📤 LUGGAGES DEBUG - airlineExtras da salvare:', this.airlineExtras);
    console.log('📤 LUGGAGES DEBUG - airportExtras da salvare:', this.airportExtras);
    console.log('📤 LUGGAGES DEBUG - passengers con extra selezionati:', this.passengers);
    console.log('📤 LUGGAGES DEBUG - totalPrice da salvare:', this.totalPrice);
    
    // Log dettagliato degli extra selezionati per ogni passeggero
    this.passengers.forEach((passenger, index) => {
      console.log(`📤 LUGGAGES DEBUG - Passeggero ${index + 1} (ID: ${passenger.index}):`);
      console.log(`📤 LUGGAGES DEBUG - - Extra selezionati:`, passenger.selectedExtras);
      
      if (passenger.selectedExtras) {
        Object.keys(passenger.selectedExtras).forEach(extraId => {
          if (passenger.selectedExtras[extraId]) {
            const extra = this.airlineExtras.find(e => e.id === parseInt(extraId)) || 
                         this.airportExtras.find(e => e.id === parseInt(extraId));
            console.log(`📤 LUGGAGES DEBUG - - Extra ID ${extraId}:`, extra);
          }
        });
      }
    });
    
    // Salva i passeggeri con gli extra selezionati
    this.savePassengersToLocalStorage();
    
    // Salva gli extra nel localStorage per la pagina di pagamento
    localStorage.setItem('airlineExtras', JSON.stringify(this.airlineExtras));
    localStorage.setItem('airportExtras', JSON.stringify(this.airportExtras));
    localStorage.setItem('baseTicketPrice', this.totalPrice.toString());
    
    console.log('📤 LUGGAGES DEBUG - Dati salvati nel localStorage:');
    console.log('📤 LUGGAGES DEBUG - - airlineExtras:', JSON.parse(localStorage.getItem('airlineExtras') || '[]'));
    console.log('📤 LUGGAGES DEBUG - - airportExtras:', JSON.parse(localStorage.getItem('airportExtras') || '[]'));
    console.log('📤 LUGGAGES DEBUG - - passengers:', JSON.parse(localStorage.getItem('passengers') || '[]'));
    console.log('📤 LUGGAGES DEBUG - - baseTicketPrice:', localStorage.getItem('baseTicketPrice'));
    
    // Gestisci la navigazione per voli con scalo
    this.handleStopoverNavigation();
  }

  // Gestisce la navigazione per voli con scalo
  private handleStopoverNavigation(): void {
    if (this.priceService.isStopoverFlight()) {
      const currentStep = this.priceService.getCurrentFlightStep();
      
      if (currentStep === 'first') {
        // Completa il primo volo e passa al secondo
        console.log('📤 LUGGAGES - Completamento extra primo volo, passaggio al secondo volo');
        this.priceService.completeFirstFlight();
        
        // Naviga alla selezione posti del secondo volo
        this.router.navigate(['/seats']);
      } else if (currentStep === 'second') {
        // Completa il secondo volo e vai al pagamento finale
        console.log('📤 LUGGAGES - Completamento extra secondo volo, passaggio al pagamento');
        this.priceService.completeSecondFlight();
        
        // Naviga al pagamento finale
        this.router.navigate(['/payment']);
      }
    } else {
      // Volo singolo - naviga direttamente al pagamento
      this.router.navigate(['/payment']);
    }
  }
  
  // Ottiene gli ID degli extra selezionati da un passeggero
  getSelectedExtrasIds(passenger: Passenger): number[] {
    if (!passenger.selectedExtras) return [];
    
    return Object.keys(passenger.selectedExtras)
      .filter(extraId => passenger.selectedExtras[extraId])
      .map(extraId => parseInt(extraId, 10));
  }
  
  // Ottiene il nome di un extra dato il suo ID
  getExtraName(extraId: number): string {
    const airlineExtra = this.airlineExtras.find(e => e.id === extraId);
    if (airlineExtra) return airlineExtra.name;
    
    const airportExtra = this.airportExtras.find(e => e.id === extraId);
    if (airportExtra) return airportExtra.name;
    
    return 'Extra non trovato';
  }
  
  // Ottiene il prezzo di un extra dato il suo ID
  getExtraPrice(extraId: number): number {
    console.log(`💲 LUGGAGES DEBUG - getExtraPrice(${extraId}) chiamato`);
    
    const airlineExtra = this.airlineExtras.find(e => e.id === extraId);
    if (airlineExtra) {
      console.log(`💲 LUGGAGES DEBUG - Extra trovato in airlineExtras:`, airlineExtra);
      console.log(`💲 LUGGAGES DEBUG - Prezzo restituito: €${airlineExtra.price}`);
      return airlineExtra.price;
    }
    
    const airportExtra = this.airportExtras.find(e => e.id === extraId);
    if (airportExtra) {
      console.log(`💲 LUGGAGES DEBUG - Extra trovato in airportExtras:`, airportExtra);
      console.log(`💲 LUGGAGES DEBUG - Prezzo restituito: €${airportExtra.price}`);
      return airportExtra.price;
    }
    
    console.error(`💲 LUGGAGES DEBUG - Extra ID ${extraId} non trovato in nessuna lista!`);
    console.error(`💲 LUGGAGES DEBUG - airlineExtras disponibili:`, this.airlineExtras);
    console.error(`💲 LUGGAGES DEBUG - airportExtras disponibili:`, this.airportExtras);
    return 0;
  }
  
  // Calcola il totale degli extra per un passeggero
  getPassengerExtrasTotal(passenger: Passenger): number {
    if (!passenger.selectedExtras) return 0;
    
    return this.getSelectedExtrasIds(passenger)
      .reduce((total, extraId) => total + this.getExtraPrice(extraId), 0);
  }

  // Indica se la selezione manuale è attiva (voli singoli)
  isManualSeatSelected(): boolean {
    if (this.isStopoverFlight()) return false; // gestione stopover separata
    return this.isManualSelectedCache === true;
  }

  // Prezzo unitario della selezione manuale (per passeggero)
  getManualSeatUnitPrice(): number {
    if (this.isStopoverFlight()) return 0;
    return this.manualSeatUnitPriceCache || 0;
  }

  // Totale "extra" per-passeggero visualizzato (include selezione manuale come extra ai fini del riepilogo)
  getPassengerExtrasDisplayTotal(passenger: Passenger): number {
    const base = this.getPassengerExtrasTotal(passenger);
    return base + (this.isManualSeatSelected() ? this.getManualSeatUnitPrice() : 0);
  }

  // Totale "extra" visualizzati (sommatoria per tutti i passeggeri)
  getAllExtrasDisplayTotal(): number {
    const perPassenger = this.passengers.map(p => this.getPassengerExtrasDisplayTotal(p));
    return perPassenger.reduce((a, b) => a + b, 0);
  }
  
  // Calcola il totale di tutti gli extra selezionati
  getAllExtrasTotal(): number {
    return this.passengers.reduce((total, passenger) => {
      return total + this.getPassengerExtrasTotal(passenger);
    }, 0);
  }

  // Ottiene il breakdown dei prezzi dal PriceService
  getPriceBreakdown() {
    return this.priceService.getPriceBreakdown();
  }

  // Ottiene il prezzo base dei biglietti
  getBaseTicketsTotal(): string {
    const breakdown = this.getPriceBreakdown();
    if (breakdown) {
      const total = breakdown.basePrice * breakdown.passengerCount;
      return total.toFixed(2);
    }
    return '0.00';
  }

  // Ottiene il prezzo dei posti
  getSeatsPrice(): number {
    const breakdown = this.getPriceBreakdown();
    return breakdown ? breakdown.seatsPrice : 0;
  }

  // Ottiene il nome della classe per il display
  getClassDisplayName(): string {
    const breakdown = this.getPriceBreakdown();
    if (!breakdown) return 'Economy';
    
    switch (breakdown.ticketClass) {
      case 'economy': return 'Economy';
      case 'business': return 'Business';
      case 'first': return 'First Class';
      default: return 'Economy';
    }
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
}
