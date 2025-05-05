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
    statistics: false
  };
  
  // Dati delle sezioni
  airplanes: any[] = [];
  flights: any[] = [];
  routes: any[] = [];
  statistics: any = null;
  revenue: any = null;
  
  // Gestione schede
  activeTab = 'airplanes';
  
  // Form di aggiunta
  showAddAirplaneForm = false;
  showAddFlightForm = false;
  showAddRouteForm = false;
  
  airplaneForm: FormGroup;
  flightForm: FormGroup;
  routeForm: FormGroup;
  
  // Liste per i form
  availableRoutes: any[] = [];
  allCities: City[] = [];

  constructor(
    private airlineService: AirlineService,
    private authService: AuthService,
    private router: Router,
    private fb: FormBuilder
  ) {
    this.airplaneForm = this.fb.group({
      registration: ['', Validators.required],
      model: ['', Validators.required],
      hasWifi: [false]
    });
    
    this.flightForm = this.fb.group({
      flightCode: ['', Validators.required],
      idRoute: ['', Validators.required],
      idAirplane: ['', Validators.required],
      departureRealTime: ['', Validators.required],
      arrivalRealTime: ['', Validators.required],
      economyPrice: ['', [Validators.required, Validators.min(0)]],
      businessPrice: ['', Validators.min(0)],
      firstClassPrice: ['', Validators.min(0)]
    });
    
    this.routeForm = this.fb.group({
      departureCityId: ['', Validators.required],
      arrivalCityId: ['', Validators.required]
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
    
    // Carica i dati iniziali
    this.loadAirplanes();
    this.loadCities();
  }

  // Caricamento città per il form delle rotte
  loadCities(): void {
    this.airlineService.getCities().subscribe({
      next: (data: City[]) => {
        this.allCities = data;
      },
      error: (error: any) => {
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

  // Toggle form di aggiunta
  toggleAddAirplaneForm(): void {
    this.showAddAirplaneForm = !this.showAddAirplaneForm;
    if (this.showAddAirplaneForm) {
      this.airplaneForm.reset();
      this.airplaneForm.patchValue({
        hasWifi: false
      });
    }
  }

  toggleAddFlightForm(): void {
    this.showAddFlightForm = !this.showAddFlightForm;
    if (this.showAddFlightForm) {
      this.flightForm.reset();
    }
  }

  toggleAddRouteForm(): void {
    this.showAddRouteForm = !this.showAddRouteForm;
    if (this.showAddRouteForm) {
      this.routeForm.reset();
    }
  }

  // Metodi per aggiungere nuovi elementi
  addAirplane(): void {
    if (this.airplaneForm.valid) {
      this.loading.airplanes = true;
      
      this.airlineService.addAirplane(this.airplaneForm.value).subscribe({
        next: (response) => {
          this.loadAirplanes();
          this.toggleAddAirplaneForm();
          // Potremmo aggiungere un messaggio di successo
        },
        error: (error) => {
          console.error('Errore nell\'aggiunta dell\'aeroplano:', error);
          this.loading.airplanes = false;
          // Potremmo visualizzare un messaggio di errore
        }
      });
    }
  }

  addFlight(): void {
    if (this.flightForm.valid) {
      this.loading.flights = true;
      
      // Creiamo una copia dei dati del form
      const flightData = {...this.flightForm.value};
      
      // Assicuriamoci che i campi di data/ora siano nel formato corretto (ISO string)
      if (flightData.departureRealTime) {
        flightData.departureRealTime = new Date(flightData.departureRealTime).toISOString();
      }
      
      if (flightData.arrivalRealTime) {
        flightData.arrivalRealTime = new Date(flightData.arrivalRealTime).toISOString();
      }
      
      // Convertiamo i campi numerici per assicurarci che siano numeri
      flightData.economyPrice = parseFloat(flightData.economyPrice);
      
      if (flightData.businessPrice) {
        flightData.businessPrice = parseFloat(flightData.businessPrice);
      }
      
      if (flightData.firstClassPrice) {
        flightData.firstClassPrice = parseFloat(flightData.firstClassPrice);
      }
      
      // Convertire idRoute a intero
      flightData.idRoute = parseInt(flightData.idRoute, 10);
      
      console.log('Dati del volo da inviare:', flightData);
      
      this.airlineService.addFlight(flightData).subscribe({
        next: (response) => {
          console.log('Volo aggiunto:', response);
          this.loadFlights();
          this.toggleAddFlightForm();
          // Potremmo aggiungere un messaggio di successo
        },
        error: (error) => {
          console.error('Errore nell\'aggiunta del volo:', error);
          this.loading.flights = false;
          // Potremmo visualizzare un messaggio di errore
        }
      });
    }
  }

  addRoute(): void {
    if (this.routeForm.valid) {
      this.loading.routes = true;
      
      // Creiamo una copia dei dati del form con solo i dati delle città
      // Questo forza il backend a cercare o creare una Route con queste città
      const routeData = {
        departureCityId: parseInt(this.routeForm.value.departureCityId, 10),
        arrivalCityId: parseInt(this.routeForm.value.arrivalCityId, 10)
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
} 