import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, Router } from '@angular/router';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { AirlineService } from '../services/airline.service';
import { AuthService } from '../services/auth.service';

interface City {
  id: number;
  name: string;
  code: string;
}

interface Extra {
  id: number;
  name: string;
  description: string;
  type: string;
  price?: number;
}

interface AirlineExtra {
  idExtra: number;
  price: number;
}

@Component({
  selector: 'app-airline-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink, FormsModule, ReactiveFormsModule],
  templateUrl: './airline-dashboard.component.html',
  styleUrls: ['./airline-dashboard.component.css']
})
export class AirlineDashboardComponent implements OnInit {
  // Dati dell'utente
  airlineInfo: any = null;
  
  // Dati per le diverse sezioni
  loading = {
    airplanes: false,
    flights: false,
    routes: false,
    statistics: false,
    extras: false
  };
  
  // Dati delle sezioni
  airplanes: any[] = [];
  flights: any[] = [];
  routes: any[] = [];
  statistics: any = null;
  revenue: any = null;
  extras: any[] = [];
  associatedExtras: any[] = [];
  availableExtras: any[] = [];
  // Prezzo selezione posto manuale
  manualSeatSelectionPrice: number | null = null;
  savingManualSeatPrice = false;
  private readonly MANUAL_SEAT_EXTRA_NAME = 'Selezione posto manuale';
  
  // Gestione schede
  activeTab = 'airplanes';
  
  // Form di aggiunta
  showAddAirplaneForm = false;
  showAddFlightForm = false;
  showAddRouteForm = false;
  showAddExtraForm = false;
  showEditExtraForm = false;
  
  airplaneForm: FormGroup;
  flightForm: FormGroup;
  routeForm: FormGroup;
  extraForm: FormGroup;
  
  // Liste per i form
  availableRoutes: any[] = [];
  allCities: City[] = [];
  
  // Per la gestione del codice volo
  isRouteSelected = false;
  suggestedFlightCode = '';
  airlinePrefix = '';
  
  // Extra in modifica
  editingExtraId: number | null = null;
  
  // Per verificare se il totale delle righe coincide con le righe per classe
  showRowsError = false;

  constructor(
    private airlineService: AirlineService,
    private authService: AuthService,
    private router: Router,
    private fb: FormBuilder
  ) {
    this.airplaneForm = this.fb.group({
      registration: ['', Validators.required],
      model: ['', Validators.required],
      // Campi per la configurazione
      totalRows: [10, [Validators.required, Validators.min(1)]],
      seatsPerRow: [6, [Validators.required, Validators.min(1), Validators.max(8)]],
      firstClassRows: [1, [Validators.required, Validators.min(0)]],
      businessClassRows: [2, [Validators.required, Validators.min(0)]],
      economyClassRows: [7, [Validators.required, Validators.min(0)]]
    }, { validators: this.validateRowsTotal });
    
    this.flightForm = this.fb.group({
      flightCode: ['', [
        Validators.required, 
        Validators.pattern('^[0-9]{1,4}$')
      ]],
      idRoute: ['', Validators.required],
      idAirplane: ['', Validators.required],
      departureRealTime: ['', Validators.required],
      arrivalRealTime: ['', Validators.required],
      economyPrice: ['', [Validators.required, Validators.min(0)]],
      businessPrice: ['', [Validators.required, Validators.min(0)]],
      firstClassPrice: ['', [Validators.required, Validators.min(0)]]
    });
    
    this.routeForm = this.fb.group({
      departureCityId: ['', Validators.required],
      arrivalCityId: ['', Validators.required]
    }, { validators: this.validateDifferentCities });
    
    this.extraForm = this.fb.group({
      name: ['', Validators.required],
      description: [''],
      type: ['airline'],
      price: ['', [Validators.required, Validators.min(0)]]
    });
  }

  ngOnInit(): void {
    // Verifica se l'utente è una compagnia aerea
    const currentUser = this.authService.getCurrentUserFromStorage();
    if (!currentUser || !currentUser.user || currentUser.user.type !== 'airline') {
      this.router.navigate(['/']);
      return;
    }
    
    this.airlineInfo = currentUser.user;
    this.airlinePrefix = this.airlineInfo?.iataCode || '';
    
    // Debug per verificare i dati dell'utente e il codice IATA
    console.log('Dati completi utente:', currentUser);
    console.log('Info compagnia aerea:', this.airlineInfo);
    console.log('Codice IATA della compagnia:', this.airlinePrefix);
    
    // Carica i dati iniziali - solo aerei e città, ma non gli extra
    this.loadAirplanes();
    this.loadCities();
    
    // Listener per verificare l'errore righe quando cambiano valori rilevanti
    this.airplaneForm.valueChanges.subscribe(() => {
      this.checkRowsError();
    });
  }

  // Logout dell'utente
  logout(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }

  // Caricamento città per il form delle rotte
  loadCities(): void {
    this.airlineService.getCities().subscribe({
      next: (data: City[]) => {
        this.allCities = data;
      },
      error: (error) => {
        console.error('Errore nel caricamento delle città:', error);
      }
    });
  }

  // Gestione delle schede
  setActiveTab(tab: string): void {
    this.activeTab = tab;
    
    // Chiudi tutti i form di aggiunta
    this.showAddAirplaneForm = false;
    this.showAddFlightForm = false;
    this.showAddRouteForm = false;
    this.showAddExtraForm = false;
    this.showEditExtraForm = false;
    
    // Carica i dati della scheda attiva
    switch (tab) {
      case 'airplanes':
        this.loadAirplanes();
        break;
      case 'flights':
        this.loadFlights();
        break;
      case 'routes':
        this.loadRoutes();
        break;
      case 'statistics':
        this.loadStatistics();
        this.loadRevenue();
        break;
      case 'extras':
        this.loadExtras();
        this.loadManualSeatSelectionPrice();
        // Carica anche i voli per la selezione
        if (this.flights.length === 0) {
          this.loadFlights();
        }
        break;
    }
  }

  // Caricamento dei dati
  loadAirplanes(): void {
    this.loading.airplanes = true;
    this.airlineService.getAirlineAirplanes().subscribe({
      next: (data) => {
        this.airplanes = data;
        this.loading.airplanes = false;
      },
      error: (error) => {
        console.error('Errore nel caricamento degli aeroplani:', error);
        this.loading.airplanes = false;
      }
    });
  }

  loadFlights(): void {
    this.loading.flights = true;
    this.airlineService.getAirlineFlights().subscribe({
      next: (data) => {
        this.flights = data;
        this.loading.flights = false;
      },
      error: (error) => {
        console.error('Errore nel caricamento dei voli:', error);
        this.loading.flights = false;
      }
    });
  }

  loadRoutes(): void {
    this.loading.routes = true;
    this.airlineService.getAirlineRoutes().subscribe({
      next: (data) => {
        this.routes = data;
        console.log('Rotte caricate:', data);
        this.loading.routes = false;
      },
      error: (error) => {
        console.error('Errore nel caricamento delle rotte:', error);
        this.loading.routes = false;
      }
    });
  }

  loadStatistics(): void {
    this.loading.statistics = true;
    this.airlineService.getFlightStatistics().subscribe({
      next: (data) => {
        this.statistics = data;
        this.loading.statistics = false;
      },
      error: (error) => {
        console.error('Errore nel caricamento delle statistiche:', error);
        this.loading.statistics = false;
      }
    });
  }

  loadRevenue(): void {
    this.airlineService.getRevenueReport().subscribe({
      next: (data) => {
        this.revenue = data;
      },
      error: (error) => {
        console.error('Errore nel caricamento del report delle entrate:', error);
      }
    });
  }

  // Carica gli extra
  loadExtras(): void {
    this.loading.extras = true;
    this.airlineService.getAirlineExtras().subscribe({
      next: (data) => {
        // Filtra: escludi extra di tipo 'airport' e l'extra speciale 'Selezione posto manuale'
        this.associatedExtras = (data.associatedExtras || []).filter((extra: Extra) =>
          extra.type !== 'airport' && extra.name !== this.MANUAL_SEAT_EXTRA_NAME
        );
        this.availableExtras = (data.availableExtras || []).filter((extra: Extra) =>
          extra.type !== 'airport' && extra.name !== this.MANUAL_SEAT_EXTRA_NAME
        );
        this.loading.extras = false;
      },
      error: (error) => {
        console.error('Errore nel caricamento degli extra:', error);
        this.loading.extras = false;
      }
    });
  }

  loadManualSeatSelectionPrice(): void {
    this.airlineService.getManualSeatSelectionPrice().subscribe({
      next: (data) => {
        this.manualSeatSelectionPrice = (data && data.configured) ? data.price : 0;
      },
      error: (error) => {
        console.error('Errore nel caricamento del prezzo selezione posto manuale:', error);
        this.manualSeatSelectionPrice = 0;
      }
    });
  }

  saveManualSeatSelectionPrice(): void {
    if (this.manualSeatSelectionPrice == null || this.manualSeatSelectionPrice < 0) {
      alert('Inserisci un prezzo valido (>= 0)');
      return;
    }
    this.savingManualSeatPrice = true;
    this.airlineService.updateManualSeatSelectionPrice(this.manualSeatSelectionPrice).subscribe({
      next: () => {
        this.savingManualSeatPrice = false;
        alert('Prezzo selezione posto manuale aggiornato');
      },
      error: (error) => {
        console.error('Errore nell\'aggiornamento del prezzo:', error);
        this.savingManualSeatPrice = false;
      }
    });
  }

  // Evita che le frecce su/giù modifichino il numero a piccoli step
  onManualSeatPriceKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown' || event.key === '-') {
      event.preventDefault();
    }
  }

  // Toggle form di aggiunta
  toggleAddAirplaneForm(): void {
    this.showAddAirplaneForm = !this.showAddAirplaneForm;
    if (this.showAddAirplaneForm) {
      this.airplaneForm.reset();
    }
  }

  toggleAddFlightForm(): void {
    this.showAddFlightForm = !this.showAddFlightForm;
    if (this.showAddFlightForm) {
      this.flightForm.reset();
      this.isRouteSelected = false;
      this.suggestedFlightCode = '';
    }
  }

  toggleAddRouteForm(): void {
    this.showAddRouteForm = !this.showAddRouteForm;
    if (this.showAddRouteForm) {
      this.routeForm.reset();
    }
  }

  toggleAddExtraForm(): void {
    this.showAddExtraForm = !this.showAddExtraForm;
    if (this.showAddExtraForm) {
      this.extraForm.reset();
      this.showEditExtraForm = false;
      this.editingExtraId = null;
    }
  }

  // Toggle form di modifica extra
  toggleEditExtraForm(extra: any = null): void {
    this.showEditExtraForm = !this.showEditExtraForm;
    
    if (this.showEditExtraForm && extra) {
      this.extraForm.patchValue({
        name: extra.name,
        description: extra.description || '',
        price: extra.price
      });
      this.editingExtraId = extra.id;
      this.showAddExtraForm = false;
    } else {
      this.editingExtraId = null;
    }
  }

  // Metodo chiamato quando viene selezionata una rotta
  onRouteSelect(): void {
    const routeId = this.flightForm.get('idRoute')?.value;
    console.log('Rotta selezionata, id:', routeId);
    if (routeId) {
      this.isRouteSelected = true;
      this.findPreviousFlightCode(routeId);
    } else {
      this.isRouteSelected = false;
      this.suggestedFlightCode = '';
      this.flightForm.patchValue({ flightCode: '' });
    }
  }

  // Trova un codice volo precedente per la rotta selezionata utilizzando l'API
  findPreviousFlightCode(routeId: number): void {
    // Chiama l'API per recuperare il codice volo precedente
    this.airlineService.getPreviousFlightCode(routeId).subscribe({
      next: (data) => {
        console.log('Risposta API codice volo precedente:', data);
        
        // Se c'è un codice precedente, lo mostriamo come suggerimento
        if (data.suggestedCode) {
          this.suggestedFlightCode = data.suggestedCode;
          this.flightForm.patchValue({ flightCode: data.suggestedCode });
        } else {
          // Nessun volo precedente per questa rotta
          this.suggestedFlightCode = '1';
          this.flightForm.patchValue({ flightCode: '1' });
        }
      },
      error: (error) => {
        console.error('Errore nel recupero del codice volo precedente:', error);
        // Fallback al metodo esistente in caso di errore
        this.fallbackFindPreviousFlightCode(routeId);
      }
    });
  }
  
  // Metodo di fallback in caso di errore con l'API
  fallbackFindPreviousFlightCode(routeId: number): void {
    // Trova tutti i voli che utilizzano questa rotta
    const routeFlights = this.flights.filter(flight => flight.idRoute === routeId);
    
    if (routeFlights.length > 0) {
      // Ordina i voli per codice volo in modo decrescente per prendere l'ultimo
      routeFlights.sort((a, b) => b.flightCode.localeCompare(a.flightCode));
      
      // Prendi il codice dell'ultimo volo
      const lastFlightCode = routeFlights[0].flightCode;
      
      // Se il codice contiene dei numeri, incrementiamo l'ultimo numero trovato
      const numericPart = lastFlightCode.substring(this.airlinePrefix.length);
      
      console.log('Codice volo precedente (fallback):', lastFlightCode);
      console.log('Prefisso compagnia:', this.airlinePrefix);
      console.log('Parte numerica estratta:', numericPart);
      
      if (/^\d+$/.test(numericPart)) {
        // Se la parte non-prefisso è tutta numerica, incrementiamo di 1
        // Assicuriamoci che non superi 4 cifre
        let newNumericValue = parseInt(numericPart) + 1;
        if (newNumericValue > 9999) {
          newNumericValue = 1; // Riparte da 1 se supera 9999
        }
        const newNumericPart = newNumericValue.toString().padStart(numericPart.length, '0');
        this.suggestedFlightCode = newNumericPart;
      } else {
        // Se contiene caratteri non numerici, suggeriamo di iniziare da 1
        this.suggestedFlightCode = "1";
      }
      
      // Impostiamo il codice volo suggerito nel form (solo la parte dopo il prefisso)
      this.flightForm.patchValue({ flightCode: this.suggestedFlightCode });
    } else {
      // Nessun volo precedente per questa rotta
      this.suggestedFlightCode = '1'; // Suggeriamo di iniziare da 1
      this.flightForm.patchValue({ flightCode: this.suggestedFlightCode });
    }
  }

  // Metodi per aggiungere nuovi elementi
  addAirplane(): void {
    if (this.airplaneForm.invalid) {
      return;
    }
    
    this.checkRowsError();
    if (this.showRowsError) {
      return;
    }
    
    const formData = this.airplaneForm.value;
    
    // Primo, creare l'aereo
    const airplaneData = {
      registration: formData.registration,
      model: formData.model
    };
    
    this.airlineService.addAirplaneWithConfig(airplaneData, {
      totalRows: formData.totalRows,
      seatsPerRow: formData.seatsPerRow,
      firstClassRows: formData.firstClassRows,
      businessClassRows: formData.businessClassRows,
      economyClassRows: formData.economyClassRows,
      firstClassPrice: 0,       // Prezzo predefinito
      businessClassPrice: 0,    // Prezzo predefinito
      economyClassPrice: 0      // Prezzo predefinito
    }).subscribe({
      next: () => {
        this.loadAirplanes();
        this.airplaneForm.reset({
          totalRows: 10,
          seatsPerRow: 6,
          firstClassRows: 1,
          businessClassRows: 2,
          economyClassRows: 7
        });
        this.showAddAirplaneForm = false;
      },
      error: (error: any) => {
        console.error('Errore nella creazione dell\'aeroplano:', error);
      }
    });
  }

  addFlight(): void {
    if (this.flightForm.valid) {
      this.loading.flights = true;
      
      // Creiamo una copia dei dati del form
      const flightData = {...this.flightForm.value};
      
      // Verifica che il codice volo sia numerico e non superi 4 cifre
      const flightCode = flightData.flightCode.toString();
      if (!/^[0-9]{1,4}$/.test(flightCode)) {
        alert('Il codice volo deve contenere solo numeri e massimo 4 cifre');
        this.loading.flights = false;
        return;
      }
      
      // Aggiungiamo il prefisso della compagnia aerea al codice volo
      flightData.flightCode = this.airlinePrefix + flightData.flightCode;
      
      // Assicuriamoci che i campi di data/ora siano nel formato corretto (ISO string)
      if (flightData.departureRealTime) {
        flightData.departureRealTime = new Date(flightData.departureRealTime).toISOString();
      }
      
      if (flightData.arrivalRealTime) {
        flightData.arrivalRealTime = new Date(flightData.arrivalRealTime).toISOString();
      }
      
      // Convertiamo i campi numerici per assicurarci che siano numeri
      flightData.economyPrice = parseFloat(flightData.economyPrice || '0');
      
      // Assicuriamoci che businessPrice e firstClassPrice siano sempre impostati
      // anche se sono vuoti nel form
      flightData.businessPrice = parseFloat(flightData.businessPrice || '0');
      flightData.firstClassPrice = parseFloat(flightData.firstClassPrice || '0');
      
      // DEBUG: Stampiamo i prezzi prima di inviarli
      console.log('Prezzi del volo prima dell\'invio:');
      console.log('Economy Price:', flightData.economyPrice, typeof flightData.economyPrice);
      console.log('Business Price:', flightData.businessPrice, typeof flightData.businessPrice);
      console.log('First Class Price:', flightData.firstClassPrice, typeof flightData.firstClassPrice);
      
      // Convertire idRoute a intero
      flightData.idRoute = parseInt(flightData.idRoute, 10);
      
      console.log('Dati del volo da inviare:', flightData);
      
      this.airlineService.addFlight(flightData).subscribe({
        next: (response) => {
          console.log('Volo aggiunto:', response);
          this.loadFlights();
          this.toggleAddFlightForm();
          // Aggiungiamo un messaggio di successo con dettagli sui prezzi
          alert(`Volo ${response.flight.flightCode} aggiunto con successo!\n\nPrezzi salvati:\n- Economy: €${response.flight.economyPrice}\n- Business: €${response.flight.businessPrice}\n- First Class: €${response.flight.firstClassPrice}`);
        },
        error: (error) => {
          console.error('Errore nell\'aggiunta del volo:', error);
          // Mostriamo il messaggio di errore dal server
          if (error.error && error.error.error) {
            console.error('Messaggio di errore dal server:', error.error.error);
            alert('Errore: ' + error.error.error);
          } else {
            alert('Si è verificato un errore durante l\'aggiunta del volo');
          }
          this.loading.flights = false;
        }
      });
    }
  }

  // Verifica se il prefisso del codice volo corrisponde al codice della compagnia aerea
  validateFlightCode(): void {
    const flightCode = this.flightForm.get('flightCode')?.value || '';
    
    // Verifica che il codice volo contenga solo numeri e non più di 4 cifre
    if (!/^[0-9]{1,4}$/.test(flightCode)) {
      this.flightForm.get('flightCode')?.setErrors({ 'pattern': true });
    }
    
    console.log('Validazione codice volo:', flightCode);
  }

  addRoute(): void {
    if (!this.routeForm.valid) {
      // evidenzia i campi non validi senza popup
      this.routeForm.markAllAsTouched();
      return;
    }

    if (this.routeForm.valid) {
      this.loading.routes = true;
      
      // Creiamo una copia dei dati del form con solo i dati delle città
      // Questo forza il backend a cercare o creare una Route con queste città
      const depId = parseInt(this.routeForm.value.departureCityId, 10);
      const arrId = parseInt(this.routeForm.value.arrivalCityId, 10);

      const routeData = {
        departureCityId: depId,
        arrivalCityId: arrId
      };
      
      console.log('Dati della rotta da inviare:', routeData);
      
      this.airlineService.addAirlineRoute(routeData).subscribe({
        next: (response) => {
          console.log('Rotta aggiunta:', response);
          this.loadRoutes();
          this.toggleAddRouteForm();
        },
        error: (error) => {
          console.error('Errore nell\'aggiunta della rotta:', error);
          this.loading.routes = false;
          alert('Errore nell\'aggiunta della rotta: ' + (error.error?.error || 'Errore sconosciuto'));
        }
      });
    }
  }

  // Metodi per eliminare elementi
  deleteAirplane(registration: string): void {
    if (confirm('Sei sicuro di voler eliminare questo aeroplano?')) {
      this.loading.airplanes = true;
      
      this.airlineService.deleteAirplane(registration).subscribe({
        next: (response) => {
          this.loadAirplanes();
          // Potremmo aggiungere un messaggio di successo
        },
        error: (error) => {
          console.error('Errore nell\'eliminazione dell\'aeroplano:', error);
          this.loading.airplanes = false;
          // Potremmo visualizzare un messaggio di errore
        }
      });
    }
  }

  deleteFlight(flightCode: string): void {
    if (confirm('Sei sicuro di voler eliminare questo volo?')) {
      this.loading.flights = true;
      
      this.airlineService.deleteFlight(flightCode).subscribe({
        next: (response) => {
          this.loadFlights();
          // Potremmo aggiungere un messaggio di successo
        },
        error: (error) => {
          console.error('Errore nell\'eliminazione del volo:', error);
          this.loading.flights = false;
          // Potremmo visualizzare un messaggio di errore
        }
      });
    }
  }

  deleteRoute(id: number): void {
    if (confirm('Sei sicuro di voler eliminare questa rotta?')) {
      this.loading.routes = true;
      
      this.airlineService.deleteAirlineRoute(id).subscribe({
        next: (response) => {
          this.loadRoutes();
          // Potremmo aggiungere un messaggio di successo
        },
        error: (error) => {
          console.error('Errore nell\'eliminazione della rotta:', error);
          this.loading.routes = false;
          // Potremmo visualizzare un messaggio di errore
        }
      });
    }
  }

  // Aggiunta di un nuovo extra
  addExtra(): void {
    if (this.extraForm.valid) {
      const extraData = {
        ...this.extraForm.value,
        type: 'airline'
      };
      
      this.airlineService.addExtra(extraData).subscribe({
        next: (response) => {
          console.log('Extra aggiunto con successo:', response);
          this.loadExtras();
          this.toggleAddExtraForm();
        },
        error: (error) => {
          console.error('Errore nell\'aggiunta dell\'extra:', error);
          alert('Errore: ' + (error.error?.error || 'Impossibile aggiungere l\'extra'));
        }
      });
    }
  }

  // Aggiornamento di un extra esistente
  updateExtra(): void {
    if (this.extraForm.valid && this.editingExtraId !== null) {
      const extraData = {
        ...this.extraForm.value,
        type: 'airline'
      };
      
      const extraId = this.editingExtraId as number;
      
      this.airlineService.updateExtra(extraId, extraData).subscribe({
        next: (response) => {
          console.log('Extra aggiornato con successo:', response);
          this.loadExtras();
          this.toggleEditExtraForm();
        },
        error: (error) => {
          console.error('Errore nell\'aggiornamento dell\'extra:', error);
          alert('Errore: ' + (error.error?.error || 'Impossibile aggiornare l\'extra'));
        }
      });
    }
  }

  // Associa un extra esistente alla compagnia aerea
  associateExtra(extraId: number): void {
    const pricePrompt = prompt('Inserisci il prezzo per questo extra:', '0.00');
    if (pricePrompt === null) {
      return; // Utente ha annullato
    }
    
    const price = parseFloat(pricePrompt);
    if (isNaN(price) || price < 0) {
      alert('Inserisci un prezzo valido (maggiore o uguale a 0)');
      return;
    }
    
    this.airlineService.associateExtra(extraId, { price }).subscribe({
      next: (response) => {
        console.log('Extra associato con successo:', response);
        this.loadExtras();
      },
      error: (error) => {
        console.error('Errore nell\'associazione dell\'extra:', error);
        alert('Errore: ' + (error.error?.error || 'Impossibile associare l\'extra'));
      }
    });
  }

  // Dissociare un extra dalla compagnia aerea
  dissociateExtra(extraId: number): void {
    if (confirm('Sei sicuro di voler rimuovere questo extra dalla tua compagnia aerea?')) {
      this.airlineService.dissociateExtra(extraId).subscribe({
        next: (response) => {
          console.log('Extra dissociato con successo:', response);
          this.loadExtras();
        },
        error: (error) => {
          console.error('Errore nella dissociazione dell\'extra:', error);
          alert('Errore: ' + (error.error?.error || 'Impossibile rimuovere l\'extra'));
        }
      });
    }
  }

  // Validatore personalizzato per verificare che il totale delle righe coincida
  validateRowsTotal(formGroup: FormGroup) {
    if (!formGroup.get('totalRows') || !formGroup.get('firstClassRows') ||
        !formGroup.get('businessClassRows') || !formGroup.get('economyClassRows')) {
      return null;
    }
    
    const totalRows = formGroup.get('totalRows')!.value || 0;
    const firstClassRows = formGroup.get('firstClassRows')!.value || 0;
    const businessClassRows = formGroup.get('businessClassRows')!.value || 0;
    const economyClassRows = formGroup.get('economyClassRows')!.value || 0;
    
    // Il totale delle righe per classe deve corrispondere al numero totale
    const totalClassRows = firstClassRows + businessClassRows + economyClassRows;
    
    if (totalRows !== totalClassRows) {
      return { rowsMismatch: true };
    }
    
    return null;
  }

  // Validatore per assicurare che le città siano diverse
  validateDifferentCities(formGroup: FormGroup) {
    const dep = formGroup.get('departureCityId')?.value;
    const arr = formGroup.get('arrivalCityId')?.value;
    if (!dep || !arr) {
      return null;
    }
    return dep === arr ? { sameCity: true } : null;
  }
  
  // Controlla errore di corrispondenza righe
  checkRowsError() {
    const formErrors = this.airplaneForm.errors;
    this.showRowsError = formErrors && formErrors['rowsMismatch'] ? true : false;
  }
  
  // Calcola il totale delle righe per classe
  getTotalClassRows(): number {
    const firstClassRows = this.airplaneForm.get('firstClassRows')?.value || 0;
    const businessClassRows = this.airplaneForm.get('businessClassRows')?.value || 0;
    const economyClassRows = this.airplaneForm.get('economyClassRows')?.value || 0;
    
    return firstClassRows + businessClassRows + economyClassRows;
  }
  
  // Genera un array per le righe di una classe specifica
  getRowsArray(classType: 'first' | 'business' | 'economy'): number[] {
    let rowCount = 0;
    
    switch (classType) {
      case 'first':
        rowCount = this.airplaneForm.get('firstClassRows')?.value || 0;
        break;
      case 'business':
        rowCount = this.airplaneForm.get('businessClassRows')?.value || 0;
        break;
      case 'economy':
        rowCount = this.airplaneForm.get('economyClassRows')?.value || 0;
        break;
    }
    
    // Limita il numero di righe visualizzate nell'anteprima
    const maxRowsToShow = 3;
    const rowsToShow = Math.min(rowCount, maxRowsToShow);
    
    return Array.from({ length: rowsToShow }, (_, i) => i + 1);
  }
  
  // Genera un array per i posti in una riga
  getSeatsArray(): string[] {
    const seatsPerRow = this.airplaneForm.get('seatsPerRow')?.value || 0;
    const seatLetters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    
    // Limita il numero di posti visualizzati nell'anteprima
    const maxSeatsToShow = Math.min(seatsPerRow, 8);
    
    return Array.from({ length: maxSeatsToShow }, (_, i) => seatLetters[i]);
  }
}
