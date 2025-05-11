import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AirlineService } from '../services/airline.service';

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

@Component({
  selector: 'app-panel',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './panel.component.html',
  styleUrl: './panel.component.css'
})
export class PanelComponent implements OnInit {
  pendingAirlines: Airline[] = [];
  airportExtras: Extra[] = [];
  loading = true;
  loadingExtras = false;
  errorMessage = '';
  searchTerm = '';
  activeTab = 'airlines';

  constructor(private airlineService: AirlineService) {}

  ngOnInit(): void {
    this.loadPendingAirlines();
  }

  setActiveTab(tab: string): void {
    this.activeTab = tab;
    if (tab === 'airlines') {
      this.loadPendingAirlines();
    } else if (tab === 'airportExtras') {
      this.loadAirportExtras();
    }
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

  approveAirline(airline: Airline): void {
    this.airlineService.approveAirline(airline.id.toString()).subscribe({
      next: (response) => {
        console.log('Compagnia aerea approvata:', response);
        this.pendingAirlines = this.pendingAirlines.filter(a => a.id !== airline.id);
      },
      error: (error: any) => {
        console.error('Errore nell\'approvazione della compagnia aerea:', error);
        this.errorMessage = 'Errore nell\'approvazione della richiesta. Riprova più tardi.';
      }
    });
  }

  denyAirline(airline: Airline): void {
    this.airlineService.denyAirline(airline.id.toString()).subscribe({
      next: (response) => {
        console.log('Compagnia aerea rifiutata:', response);
        this.pendingAirlines = this.pendingAirlines.filter(a => a.id !== airline.id);
      },
      error: (error: any) => {
        console.error('Errore nel rifiuto della compagnia aerea:', error);
        this.errorMessage = 'Errore nel rifiuto della richiesta. Riprova più tardi.';
      }
    });
  }

  get filteredAirlines(): Airline[] {
    return this.pendingAirlines.filter(airline => 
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
}
