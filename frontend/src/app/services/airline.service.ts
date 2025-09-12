import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';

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

interface AirplaneConfig {
  totalRows: number;
  seatsPerRow: number;
  firstClassRows: number;
  businessClassRows: number;
  economyClassRows: number;
  firstClassPrice: number;
  businessClassPrice: number;
  economyClassPrice: number;
}

@Injectable({
  providedIn: 'root'
})
export class AirlineService {
  private apiUrl = environment.apiUrl;

  constructor(
    private http: HttpClient,
    private authService: AuthService
  ) {
    // Log per debug
    console.log('API URL configurato:', this.apiUrl);
  }

  // Funzione per ottenere gli headers con il token di autorizzazione
  private getAuthHeaders() {
    const token = this.authService.getToken();
    return {
      headers: new HttpHeaders({
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      })
    };
  }

  // Metodi per le richieste pendenti
  getAirlinePendingRequests(): Observable<any> {
    return this.http.get(`${this.apiUrl}/airlines/pending`);
  }
  
  // Metodo mantenuto per retrocompatibilità
  getPendingAirlines(): Observable<any> {
    return this.getAirlinePendingRequests();
  }

  // Metodo per ottenere tutte le compagnie aeree approvate
  getAllApprovedAirlines(): Observable<any> {
    return this.http.get(`${this.apiUrl}/public/airlines`);
  }

  approveAirline(airlineId: string): Observable<any> {
    return this.http.put(`${this.apiUrl}/airlines/${airlineId}/approve`, {});
  }

  denyAirline(airlineId: string): Observable<any> {
    return this.http.put(`${this.apiUrl}/airlines/${airlineId}/deny`, {});
  }

  // Metodo per aggiungere direttamente una compagnia aerea dall'admin
  addAirline(airlineData: any): Observable<any> {
    return this.http.post(`${this.apiUrl}/admin/airlines`, airlineData);
  }

  // Metodo per ottenere gli aeroplani della compagnia aerea
  getAirlineAirplanes(): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/airline/airplanes`, this.getAuthHeaders());
  }

  getAirlineFlights(): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/airline/flights`);
  }

  getAirlineRoutes(): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/airline/routes`);
  }

  getFlightStatistics(): Observable<any> {
    return this.http.get<any>(`${this.apiUrl}/airline/statistics/flights`);
  }

  getRevenueReport(): Observable<any> {
    return this.http.get<any>(`${this.apiUrl}/airline/statistics/revenue`);
  }

  // Nuovo metodo per ottenere i codici volo precedenti
  getPreviousFlightCode(routeId: number): Observable<any> {
    return this.http.get<any>(`${this.apiUrl}/airline/routes/${routeId}/previous-flight-code`);
  }

  // Metodi per gestire le città
  getCities(): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/cities`);
  }
  
  addCity(cityData: any): Observable<any> {
    return this.http.post(`${this.apiUrl}/cities`, cityData);
  }
  
  // Metodi per gestire gli aeroporti
  getAirports(): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/airports`);
  }
  
  getAirportsByCity(cityId: number): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/cities/${cityId}/airports`);
  }
  
  addAirport(airportData: any): Observable<any> {
    return this.http.post(`${this.apiUrl}/airports`, airportData);
  }
  
  // Metodi per gestire gli extra degli aeroporti
  getAirportExtrasByAirport(airportId: number): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/airports/${airportId}/extras`);
  }
  
  addAirportExtra(airportId: number, extraData: any): Observable<any> {
    return this.http.post(`${this.apiUrl}/airports/${airportId}/extras`, extraData);
  }
  
  updateAirportExtraPrice(airportId: number, extraId: number, priceData: any): Observable<any> {
    return this.http.put(`${this.apiUrl}/airports/${airportId}/extras/${extraId}`, priceData);
  }
  
  removeAirportExtra(airportId: number, extraId: number): Observable<any> {
    return this.http.delete(`${this.apiUrl}/airports/${airportId}/extras/${extraId}`);
  }

  // Nuovi metodi per la gestione di aeroplani, voli e rotte
  addAirplane(airplaneData: any): Observable<any> {
    return this.http.post(`${this.apiUrl}/airline/airplanes`, airplaneData);
  }

  deleteAirplane(registration: string): Observable<any> {
    return this.http.delete(`${this.apiUrl}/airline/airplanes/${registration}`);
  }

  addFlight(flightData: any): Observable<any> {
    return this.http.post(`${this.apiUrl}/airline/flights`, flightData);
  }

  deleteFlight(flightCode: string): Observable<any> {
    return this.http.delete(`${this.apiUrl}/airline/flights/${flightCode}`);
  }

  addAirlineRoute(routeData: any): Observable<any> {
    return this.http.post(`${this.apiUrl}/airline/routes`, routeData);
  }

  deleteAirlineRoute(routeId: number): Observable<any> {
    return this.http.delete(`${this.apiUrl}/airline/routes/${routeId}`);
  }

  // Gestione dei servizi extra sui voli
  getFlightExtras(flightCode: string): Observable<any> {
    return this.http.get(`${this.apiUrl}/airline/flights/${flightCode}/extras`);
  }

  addFlightExtra(flightCode: string, extraId: number): Observable<any> {
    return this.http.post(`${this.apiUrl}/airline/flights/${flightCode}/extras`, { idExtra: extraId });
  }

  removeFlightExtra(flightCode: string, extraId: number): Observable<any> {
    return this.http.delete(`${this.apiUrl}/airline/flights/${flightCode}/extras/${extraId}`);
  }

  // Metodi per la gestione degli extra
  getAirlineExtras(): Observable<any> {
    return this.http.get<any>(`${this.apiUrl}/airline/extras`);
  }

  // Prezzo selezione posto manuale (AirlineExtra specifico)
  getManualSeatSelectionPrice(): Observable<any> {
    return this.http.get<any>(`${this.apiUrl}/airline/manual-seat-selection-price`);
  }

  updateManualSeatSelectionPrice(price: number): Observable<any> {
    return this.http.put(`${this.apiUrl}/airline/manual-seat-selection-price`, { price });
  }
  
  // Metodo per ottenere gli extra dell'aeroporto
  getAirportExtras(): Observable<any> {
    return this.http.get<any>(`${this.apiUrl}/airport/extras`);
  }

  addExtra(extraData: any): Observable<any> {
    return this.http.post(`${this.apiUrl}/airline/extras`, extraData);
  }

  updateExtra(extraId: number, extraData: any): Observable<any> {
    return this.http.put(`${this.apiUrl}/airline/extras/${extraId}`, extraData);
  }

  // Metodo specifico per aggiornare solo il prezzo
  updateExtraPrice(extraId: number, priceData: any): Observable<any> {
    return this.http.put(`${this.apiUrl}/airline/extras/${extraId}/price`, priceData);
  }

  deleteExtra(extraId: number): Observable<any> {
    return this.http.delete(`${this.apiUrl}/airline/extras/${extraId}`);
  }

  // Associare un extra esistente alla compagnia aerea
  associateExtra(extraId: number, priceData: any): Observable<any> {
    return this.http.post(`${this.apiUrl}/airline/extras/associate/${extraId}`, priceData);
  }

  // Dissociare un extra dalla compagnia aerea
  dissociateExtra(extraId: number): Observable<any> {
    return this.http.delete(`${this.apiUrl}/airline/extras/dissociate/${extraId}`);
  }

  // Questi metodi non sono più necessari con la nuova implementazione,
  // ma li manteniamo per retrocompatibilità
  addAirlineExtra(airlineExtraData: any): Observable<any> {
    // Utilizza l'endpoint di aggiornamento del prezzo
    return this.updateExtraPrice(airlineExtraData.idExtra, { price: airlineExtraData.price });
  }

  updateAirlineExtra(airlineExtraData: any): Observable<any> {
    // Utilizza l'endpoint di aggiornamento del prezzo
    return this.updateExtraPrice(airlineExtraData.idExtra, { price: airlineExtraData.price });
  }

  removeAirlineExtra(extraId: number): Observable<any> {
    // Utilizza il nuovo endpoint per dissociare l'extra
    return this.dissociateExtra(extraId);
  }

  // Aggiungi un nuovo aereo con configurazione
  addAirplaneWithConfig(airplaneData: any, configData: AirplaneConfig): Observable<any> {
    return this.http.post(`${this.apiUrl}/airline/airplanes/with-config`, {
      airplane: airplaneData,
      config: configData
    }, this.getAuthHeaders());
  }
} 
