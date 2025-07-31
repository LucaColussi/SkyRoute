import { Component, OnInit } from '@angular/core';
import { RouterLink, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../services/auth.service';
import { SearchService, SearchParams } from '../services/search.service';
import { CityAutocompleteComponent } from '../components/city-autocomplete.component';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [RouterLink, CommonModule, FormsModule, CityAutocompleteComponent],
  templateUrl: './home.component.html',
  styleUrl: './home.component.css'
})
export class HomeComponent implements OnInit {
  isLoggedIn = false;
  userName: string = '';
  userType: string = '';
  
  // Parametri di ricerca
  from: string = '';
  to: string = '';
  departureDate: string = '';
  returnDate: string = '';
  passengers: number = 1;
  selectedClass: 'economy' | 'business' | 'first' = 'economy';

  constructor(
    private authService: AuthService,
    private searchService: SearchService,
    private router: Router
  ) {}

  ngOnInit() {
    this.isLoggedIn = this.authService.isLoggedIn();
    if (this.isLoggedIn) {
      const currentUser = this.authService.getCurrentUserFromStorage();
      if (currentUser && currentUser.user) {
        // Se l'utente ha firstName, è un passeggero
        if (currentUser.user.firstName) {
          this.userName = currentUser.user.firstName || '';
          this.userType = 'passenger';
        } 
        // Se l'utente ha name, è una compagnia aerea
        else if (currentUser.user.name) {
          this.userName = currentUser.user.name || '';
          this.userType = 'airline';
        }
      }
    }
    
    // Imposta la data minima a oggi
    const today = new Date();
    this.departureDate = today.toISOString().split('T')[0];
    
    // Imposta la data di ritorno a domani
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    this.returnDate = tomorrow.toISOString().split('T')[0];
  }

  navigateToProfile() {
    if (this.userType === 'airline') {
      this.router.navigate(['/airline-dashboard']);
    } else {
      this.router.navigate(['/user-page']);
    }
  }

  logout() {
    this.authService.logout();
    this.isLoggedIn = false;
    this.router.navigate(['/login']);
  }

  searchFlights() {
    // Validazione: almeno un campo deve essere compilato per fare una ricerca mirata
    const hasSearchCriteria = this.from.trim() || this.to.trim() || this.departureDate;

    if (!hasSearchCriteria) {
      // Se non ci sono criteri, mostra tutti i voli disponibili
      this.searchService.clearSearchParams();
    } else {
      // Crea i parametri di ricerca con i campi compilati
      const searchParams: SearchParams = {
        from: this.from.trim() || '',
        to: this.to.trim() || '',
        departureDate: this.departureDate || '',
        returnDate: this.returnDate || undefined,
        passengers: this.passengers,
        class: this.selectedClass
      };

      // Salva i parametri di ricerca
      this.searchService.setSearchParams(searchParams);
    }

    // Naviga alla pagina dei voli
    this.router.navigate(['/flights']);
  }

  onFromCitySelected(cityName: string) {
    this.from = cityName;
  }

  onToCitySelected(cityName: string) {
    this.to = cityName;
  }

  onDepartureDateChange() {
    // Se la data di ritorno è prima della data di andata, aggiornala
    if (this.returnDate && this.returnDate < this.departureDate) {
      const returnDate = new Date(this.departureDate);
      returnDate.setDate(returnDate.getDate() + 1);
      this.returnDate = returnDate.toISOString().split('T')[0];
    }
  }

  setDestination(cityName: string) {
    if (!this.from) {
      this.from = cityName;
    } else if (!this.to) {
      this.to = cityName;
    } else {
      // Se entrambi sono già impostati, sostituisci la destinazione
      this.to = cityName;
    }
  }
}
