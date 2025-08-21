import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { AirlineService } from '../services/airline.service';
import { AdminService } from '../services/admin.service';
import { Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

interface Airline {
  id: number;
  name: string;
  iataCode: string;
  icaoCode: string;
  country: string;
  email: string;
  requestStatus: string;
}

interface Extra {
  id: number;
  name: string;
  description: string;
  type: string;
  price?: number;
}

interface City {
  id: number;
  name: string;
}

interface Airport {
  id: number;
  name: string;
  idCity: number;
  cityName: string;
}

interface NewExtra {
  name: string;
  description: string;
  price: number;
  type: string;
}

@Component({
  selector: 'app-panel',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule],
  templateUrl: './panel.component.html',
  styleUrl: './panel.component.css'
})
export class PanelComponent implements OnInit {
  pendingAirlines: Airline[] = [];
  approvedAirlines: Airline[] = [];
  airportExtras: Extra[] = [];
  cities: City[] = [];
  airports: Airport[] = [];
  selectedAirport: Airport | null = null;
  airportSpecificExtras: Extra[] = [];
  
  loading = true;
  loadingApproved = false;
  loadingExtras = false;
  loadingCities = false;
  loadingAirports = false;
  loadingAirportExtras = false;
  savingAirline = false;
  
  errorMessage = '';
  searchTerm = '';
  activeTab = 'airlines';

  // Users tab state
  newUserEmailToDelete = '';
  deletingUser = false;
  deleteResult: { message?: string; counts?: any; deleted?: boolean } | null = null;
  
  // Modal states
  showAddAirlineModal = false;
  
  // Form data
  newCity = { name: '' };
  newAirport = { name: '', idCity: 0 };
  newAirline = {
    name: '',
    iataCode: '',
    icaoCode: '',
    country: '',
    email: '',
    password: ''
  };
  
  // Form per gli extra
  extraForm: FormGroup;
  showAddExtraToAirportForm = false;
  allAvailableExtras: Extra[] = [];
  editingExtraId: number | null = null;
  showEditExtraForm = false;
  
  // Per la nuova funzionalità di associazione extra
  showAssociateExtraForm = false;
  loadingAllExtras = false;
  selectedExtraToAssociate: Extra | null = null;
  extraAssociationPrice: number | null = null;
  
  constructor(
    private airlineService: AirlineService,
    private adminService: AdminService,
    private fb: FormBuilder,
  private router: Router,
  private authService: AuthService
  ) {
    this.extraForm = this.fb.group({
      name: ['', Validators.required],
      description: [''],
      price: ['', [Validators.required, Validators.min(0)]],
      type: ['airport']
    });
  }

  ngOnInit(): void {
    this.loadPendingAirlines();
    this.loadApprovedAirlines();
  }

  setActiveTab(tab: string): void {
    this.activeTab = tab;
    if (tab === 'airlines') {
      this.loadPendingAirlines();
      this.loadApprovedAirlines();
    } else if (tab === 'airportExtras') {
      this.loadAirportExtras();
    } else if (tab === 'cities') {
      this.loadCities();
    } else if (tab === 'airports') {
      this.loadAirports();
    } else if (tab === 'users') {
      // no preloading required yet
    }
  }

  // Admin user deletion helpers
  deleteUserByEmail(): void {
    this.deleteResult = null;
    this.errorMessage = '';
    const email = this.newUserEmailToDelete.trim();
    if (!email) return;
    if (!confirm(`Confermi l'eliminazione dell'utente ${email}?`)) return;
    this.deletingUser = true;
    this.adminService.deleteUserByEmail(email).subscribe({
      next: (res) => {
        this.deleteResult = res;
        this.deletingUser = false;
        // After delete, verify user no longer exists
        this.verifyUserDeleted(email);
      },
      error: (err) => {
        this.errorMessage = err?.error?.error || 'Errore durante l\'eliminazione utente';
        this.deletingUser = false;
      }
    });
  }

  verifyUserDeleted(email: string): void {
    this.adminService.checkUserExists(email).subscribe({
      next: (res) => {
        if (this.deleteResult) {
          this.deleteResult.message = (this.deleteResult.message || 'Operazione completata') + (res.exists ? ' (ATTENZIONE: utente ancora presente)' : ' (Verifica OK: utente non presente)');
        }
      },
      error: () => {
        // No-op; we already have a server response
      }
    });
  }

  loadPendingAirlines(): void {
    this.loading = true;
    this.airlineService.getPendingAirlines().subscribe({
      next: (airlines: Airline[]) => {
        this.pendingAirlines = airlines;
        this.loading = false;
      },
      error: (error: any) => {
        console.error('Errore nel caricamento delle richieste:', error);
        this.errorMessage = 'Errore nel caricamento delle richieste. Riprova più tardi.';
        this.loading = false;
      }
    });
  }

  loadApprovedAirlines(): void {
    this.loadingApproved = true;
    this.airlineService.getAllApprovedAirlines().subscribe({
      next: (airlines: Airline[]) => {
        this.approvedAirlines = airlines;
        this.loadingApproved = false;
      },
      error: (error: any) => {
        console.error('Errore nel caricamento delle compagnie aeree approvate:', error);
        this.errorMessage = 'Errore nel caricamento delle compagnie aeree approvate. Riprova più tardi.';
        this.loadingApproved = false;
      }
    });
  }

  loadAirportExtras(): void {
    this.loadingExtras = true;
    this.airlineService.getAirportExtras().subscribe({
      next: (extras: Extra[]) => {
        this.airportExtras = extras;
        this.loadingExtras = false;
      },
      error: (error: any) => {
        console.error('Errore nel caricamento degli extra aeroportuali:', error);
        this.errorMessage = 'Errore nel caricamento degli extra aeroportuali. Riprova più tardi.';
        this.loadingExtras = false;
      }
    });
  }
  
  loadCities(): void {
    this.loadingCities = true;
    this.airlineService.getCities().subscribe({
      next: (cities: City[]) => {
        this.cities = cities;
        this.loadingCities = false;
      },
      error: (error: any) => {
        console.error('Errore nel caricamento delle città:', error);
        this.errorMessage = 'Errore nel caricamento delle città. Riprova più tardi.';
        this.loadingCities = false;
      }
    });
  }
  
  loadAirports(): void {
    this.loadingAirports = true;
    this.airlineService.getAirports().subscribe({
      next: (airports: Airport[]) => {
        this.airports = airports;
        this.loadingAirports = false;
      },
      error: (error: any) => {
        console.error('Errore nel caricamento degli aeroporti:', error);
        this.errorMessage = 'Errore nel caricamento degli aeroporti. Riprova più tardi.';
        this.loadingAirports = false;
      }
    });
  }
  
  loadAirportSpecificExtras(airport: Airport): void {
    this.selectedAirport = airport;
    this.loadingAirportExtras = true;
    
    // Resetta il form e lo stato di modifica
    this.extraForm.reset();
    this.extraForm.patchValue({ type: 'airport' });
    this.showEditExtraForm = false;
    this.editingExtraId = null;
    this.showAddExtraToAirportForm = false;
    
    // Carica gli extra dell'aeroporto
    this.airlineService.getAirportExtrasByAirport(airport.id).subscribe({
      next: (extras: Extra[]) => {
        this.airportSpecificExtras = extras;
        
        // Carica tutti gli extra disponibili per poterne associare di nuovi
        this.loadAllExtras();
        
        this.loadingAirportExtras = false;
      },
      error: (error: any) => {
        console.error(`Errore nel caricamento degli extra per l'aeroporto ${airport.name}:`, error);
        this.errorMessage = `Errore nel caricamento degli extra per l'aeroporto ${airport.name}. Riprova più tardi.`;
        this.loadingAirportExtras = false;
      }
    });
  }
  
  loadAllExtras(): void {
    // Carica tutti gli extra esistenti che potrebbero essere associati all'aeroporto
    this.loadingAllExtras = true;
    this.airlineService.getAirportExtras().subscribe({
      next: (extras: Extra[]) => {
        // Filtra solo gli extra di tipo airport
        let airportExtras = extras.filter(extra => extra.type === 'airport');
        
        // Rimuove eventuali duplicati basandosi sull'ID
        const uniqueExtraIds = new Set<number>();
        airportExtras = airportExtras.filter(extra => {
          if (uniqueExtraIds.has(extra.id)) {
            return false; // Extra già presente, lo escludiamo
          }
          uniqueExtraIds.add(extra.id);
          return true; // Extra unico, lo manteniamo
        });
        
        // Rimuovi gli extra già associati all'aeroporto
        if (this.airportSpecificExtras.length > 0) {
          const existingExtraIds = this.airportSpecificExtras.map(extra => extra.id);
          this.allAvailableExtras = airportExtras.filter(extra => 
            !existingExtraIds.includes(extra.id)
          );
        } else {
          this.allAvailableExtras = airportExtras;
        }
        
        this.loadingAllExtras = false;
      },
      error: (error: any) => {
        console.error('Errore nel caricamento di tutti gli extra:', error);
        this.loadingAllExtras = false;
      }
    });
  }
  
  // Toggle form di aggiunta extra a un aeroporto
  toggleAddExtraToAirportForm(): void {
    this.showAddExtraToAirportForm = !this.showAddExtraToAirportForm;
    if (this.showAddExtraToAirportForm) {
      this.extraForm.reset();
      this.extraForm.patchValue({ type: 'airport' });
      this.showEditExtraForm = false;
      this.editingExtraId = null;
    }
  }
  
  // Toggle form di modifica extra
  toggleEditExtraForm(extra?: Extra | null): void {
    this.showEditExtraForm = !this.showEditExtraForm;
    
    if (this.showEditExtraForm && extra) {
      this.extraForm.patchValue({
        name: extra.name,
        description: extra.description || '',
        price: extra.price,
        type: 'airport'
      });
      this.editingExtraId = extra.id;
      this.showAddExtraToAirportForm = false;
    } else {
      this.editingExtraId = null;
    }
  }
  
  // Aggiunta di un nuovo extra all'aeroporto
  addExtraToAirport(): void {
    if (this.extraForm.valid && this.selectedAirport) {
      const extraData = this.extraForm.value;
      
      this.loadingAirportExtras = true;
      this.airlineService.addAirportExtra(this.selectedAirport.id, extraData).subscribe({
        next: (response) => {
          console.log('Extra aggiunto con successo all\'aeroporto:', response);
          this.loadAirportSpecificExtras(this.selectedAirport!);
          this.showAddExtraToAirportForm = false;
        },
        error: (error) => {
          console.error('Errore nell\'aggiunta dell\'extra all\'aeroporto:', error);
          this.errorMessage = `Errore: ${error.error?.error || 'Impossibile aggiungere l\'extra'}`;
          this.loadingAirportExtras = false;
        }
      });
    }
  }
  
  // Aggiornamento del prezzo di un extra dell'aeroporto
  updateAirportExtraPrice(): void {
    if (this.extraForm.valid && this.editingExtraId !== null && this.selectedAirport) {
      const priceData = {
        price: this.extraForm.value.price
      };
      
      this.loadingAirportExtras = true;
      this.airlineService.updateAirportExtraPrice(
        this.selectedAirport.id, 
        this.editingExtraId, 
        priceData
      ).subscribe({
        next: (response) => {
          console.log('Prezzo dell\'extra aggiornato con successo:', response);
          this.loadAirportSpecificExtras(this.selectedAirport!);
          this.showEditExtraForm = false;
        },
        error: (error) => {
          console.error('Errore nell\'aggiornamento del prezzo dell\'extra:', error);
          this.errorMessage = `Errore: ${error.error?.error || 'Impossibile aggiornare il prezzo dell\'extra'}`;
          this.loadingAirportExtras = false;
        }
      });
    }
  }
  
  // Toggle del form per associare un extra esistente
  toggleAssociateExtraForm(): void {
    this.showAssociateExtraForm = !this.showAssociateExtraForm;
    
    if (this.showAssociateExtraForm) {
      this.loadAllExtras();
      this.selectedExtraToAssociate = null;
      this.extraAssociationPrice = null;
      this.showAddExtraToAirportForm = false;
      this.showEditExtraForm = false;
    }
  }
  
  // Seleziona un extra da associare
  selectExtraToAssociate(extra: Extra): void {
    this.selectedExtraToAssociate = extra;
    this.extraAssociationPrice = 0;
  }
  
  // Conferma l'associazione dell'extra selezionato
  confirmAssociateExtra(): void {
    if (!this.selectedAirport || !this.selectedExtraToAssociate || this.extraAssociationPrice === null) {
      return;
    }
    
    const extraData = {
      idExtra: this.selectedExtraToAssociate.id,
      price: this.extraAssociationPrice
    };
    
    this.loadingAirportExtras = true;
    this.airlineService.addAirportExtra(this.selectedAirport.id, extraData).subscribe({
      next: (response) => {
        console.log('Extra associato con successo all\'aeroporto:', response);
        this.loadAirportSpecificExtras(this.selectedAirport!);
        this.showAssociateExtraForm = false;
      },
      error: (error) => {
        console.error('Errore nell\'associazione dell\'extra all\'aeroporto:', error);
        this.errorMessage = `Errore: ${error.error?.error || 'Impossibile associare l\'extra'}`;
        this.loadingAirportExtras = false;
      }
    });
  }
  
  // Rimozione di un extra dall'aeroporto
  removeExtraFromAirport(extraId: number): void {
    if (!this.selectedAirport) return;
    
    if (confirm('Sei sicuro di voler rimuovere questo extra dall\'aeroporto?')) {
      this.loadingAirportExtras = true;
      this.airlineService.removeAirportExtra(this.selectedAirport.id, extraId).subscribe({
        next: (response) => {
          console.log('Extra rimosso con successo dall\'aeroporto:', response);
          this.loadAirportSpecificExtras(this.selectedAirport!);
        },
        error: (error) => {
          console.error('Errore nella rimozione dell\'extra dall\'aeroporto:', error);
          this.errorMessage = `Errore: ${error.error?.error || 'Impossibile rimuovere l\'extra'}`;
          this.loadingAirportExtras = false;
        }
      });
    }
  }

  // Metodi per salvare nuove compagnie aeree
  saveNewAirline(): void {
    if (!this.isNewAirlineFormValid()) {
      return;
    }
    
    this.savingAirline = true;
    this.airlineService.addAirline(this.newAirline).subscribe({
      next: (response: any) => {
        console.log('Compagnia aerea aggiunta con successo:', response);
        this.pendingAirlines.push(response.airline);
        this.toggleAddAirlineModal();
        this.savingAirline = false;
      },
      error: (error: any) => {
        console.error('Errore nell\'aggiunta della compagnia aerea:', error);
        this.errorMessage = 'Errore nell\'aggiunta della compagnia aerea. Riprova più tardi.';
        this.savingAirline = false;
      }
    });
  }

  isNewAirlineFormValid(): boolean {
    return !!(
      this.newAirline.name.trim() &&
      this.newAirline.iataCode.trim() &&
      this.newAirline.icaoCode.trim() &&
      this.newAirline.country.trim() &&
      this.newAirline.email.trim() &&
      this.newAirline.password.trim()
    );
  }

  get filteredAirlines(): Airline[] {
    return this.pendingAirlines.filter(airline => 
      airline.name.toLowerCase().includes(this.searchTerm.toLowerCase()) ||
      airline.iataCode.toLowerCase().includes(this.searchTerm.toLowerCase()) ||
      airline.email.toLowerCase().includes(this.searchTerm.toLowerCase()) ||
      airline.country.toLowerCase().includes(this.searchTerm.toLowerCase())
    );
  }

  get filteredApprovedAirlines(): Airline[] {
    return this.approvedAirlines.filter(airline => 
      airline.name.toLowerCase().includes(this.searchTerm.toLowerCase()) ||
      airline.iataCode.toLowerCase().includes(this.searchTerm.toLowerCase()) ||
      airline.email.toLowerCase().includes(this.searchTerm.toLowerCase()) ||
      airline.country.toLowerCase().includes(this.searchTerm.toLowerCase())
    );
  }

  get filteredAirportExtras(): Extra[] {
    return this.airportExtras.filter(extra => 
      extra.name.toLowerCase().includes(this.searchTerm.toLowerCase()) ||
      extra.description?.toLowerCase().includes(this.searchTerm.toLowerCase()) ||
      extra.type.toLowerCase().includes(this.searchTerm.toLowerCase())
    );
  }
  
  get filteredCities(): City[] {
    return this.cities.filter(city => 
      city.name.toLowerCase().includes(this.searchTerm.toLowerCase())
    );
  }
  
  get filteredAirports(): Airport[] {
    return this.airports.filter(airport => 
      airport.name.toLowerCase().includes(this.searchTerm.toLowerCase()) ||
      airport.cityName.toLowerCase().includes(this.searchTerm.toLowerCase())
    );
  }
  
  get filteredAirportSpecificExtras(): Extra[] {
    return this.airportSpecificExtras.filter(extra => 
      extra.name.toLowerCase().includes(this.searchTerm.toLowerCase()) ||
      extra.description?.toLowerCase().includes(this.searchTerm.toLowerCase()) ||
      extra.type.toLowerCase().includes(this.searchTerm.toLowerCase())
    );
  }

  addCity(): void {
    if (!this.newCity.name.trim()) {
      this.errorMessage = 'Il nome della città non può essere vuoto';
      return;
    }
    
    this.loadingCities = true;
    this.airlineService.addCity(this.newCity).subscribe({
      next: (city: City) => {
        this.cities.push(city);
        this.newCity = { name: '' };
        this.loadingCities = false;
      },
      error: (error: any) => {
        console.error('Errore nell\'aggiunta della città:', error);
        this.errorMessage = 'Errore nell\'aggiunta della città. Riprova più tardi.';
        this.loadingCities = false;
      }
    });
  }
  
  addAirport(): void {
    if (!this.newAirport.name.trim()) {
      this.errorMessage = 'Il nome dell\'aeroporto non può essere vuoto';
      return;
    }
    
    if (!this.newAirport.idCity) {
      this.errorMessage = 'Seleziona una città per l\'aeroporto';
      return;
    }
    
    this.loadingAirports = true;
    this.airlineService.addAirport(this.newAirport).subscribe({
      next: (airport: Airport) => {
        this.airports.push(airport);
        this.newAirport = { name: '', idCity: 0 };
        this.loadingAirports = false;
      },
      error: (error: any) => {
        console.error('Errore nell\'aggiunta dell\'aeroporto:', error);
        this.errorMessage = 'Errore nell\'aggiunta dell\'aeroporto. Riprova più tardi.';
        this.loadingAirports = false;
      }
    });
  }
  
  toggleAddAirlineModal(): void {
    this.showAddAirlineModal = !this.showAddAirlineModal;
    if (!this.showAddAirlineModal) {
      // Reset form when closing modal
      this.newAirline = {
        name: '',
        iataCode: '',
        icaoCode: '',
        country: '',
        email: '',
        password: ''
      };
    }
  }

  // Logout admin e redirect alla home
  logout(): void {
  // Usa il servizio di autenticazione per eseguire il logout e reindirizza alla pagina di accesso
  this.authService.logout();
  this.router.navigateByUrl('/login');
  }
}
