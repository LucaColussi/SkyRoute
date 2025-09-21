import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, of, forkJoin, throwError } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { environment } from '../../environments/environment';

export interface FlightRoute {
  departureCityId?: number;
  arrivalCityId?: number;
  departureCityName?: string;
  arrivalCityName?: string;
  departureAirport?: number;
  arrivalAirport?: number;
  departureAirportName?: string;
  arrivalAirportName?: string;
}

export interface Flight {
  id: number;
  flightCode: string;
  departureCity: string;
  arrivalCity: string;
  departureRealTime: string;
  arrivalRealTime: string;
  departureTime?: string;
  arrivalTime?: string;
  economyPrice: number;
  businessPrice?: number;
  firstClassPrice?: number;
  airline: {
    name: string;
    iataCode: string;
  };
  departureAirportId?: number;
  arrivalAirportId?: number;
  departureAirportName?: string;
  arrivalAirportName?: string;
  route?: FlightRoute;
}

export interface FlightWithStopover {
  firstFlight: Flight;
  secondFlight: Flight;
  totalPrice: number;
  totalDuration: number;  // in minuti
  stopoverDuration: number;  // in minuti
  stopoverCity: string;
}

export interface Airline {
  id: number;
  name: string;
  iataCode: string;
  country: string;
}

export interface FlightFilters {
  airlines?: string[];
  minPrice?: number | null;
  maxPrice?: number | null;
  departureCity?: string;
  arrivalCity?: string;
  includeStopover?: boolean;
}

@Injectable({
  providedIn: 'root'
})
export class FlightService {
  private apiUrl = environment.apiUrl || 'http://localhost:5001';

  constructor(private http: HttpClient) {}

  getFlights(): Observable<Flight[]> {
    return this.http.get<Flight[]>(`${this.apiUrl}/public/flights`)
      .pipe(
        catchError(error => {
          console.error('Errore nel recupero dei voli:', error);
          return throwError(() => error);
        })
      );
  }

  calculateFlightsWithStopovers(flights: Flight[]): FlightWithStopover[] {
    const flightsWithStopovers: FlightWithStopover[] = [];
    
    for (let i = 0; i < flights.length; i++) {
      const firstFlight = flights[i];
      
      // Iteriamo su tutti i voli possibili come secondo volo
      for (let j = 0; j < flights.length; j++) {
        if (i === j) continue; // Salta lo stesso volo
        
        const secondFlight = flights[j];
        
        if (firstFlight.arrivalCity === secondFlight.departureCity) {
          // Calcola il tempo di scalo (in minuti)
          const firstArrival = new Date(firstFlight.arrivalRealTime).getTime();
          const secondDeparture = new Date(secondFlight.departureRealTime).getTime();
          const stopoverDuration = (secondDeparture - firstArrival) / (1000 * 60);
          
          // Verifica che il secondo volo parta almeno 2 ore dopo l'arrivo del primo
          if (stopoverDuration >= 120) {
            // Calcola la durata totale del viaggio
            const firstDeparture = new Date(firstFlight.departureRealTime).getTime();
            const secondArrival = new Date(secondFlight.arrivalRealTime).getTime();
            const totalDuration = (secondArrival - firstDeparture) / (1000 * 60);
            
            // Calcola il prezzo totale (somma dei prezzi economy)
            const totalPrice = (firstFlight.economyPrice || 0) + (secondFlight.economyPrice || 0);
            
            // Crea e aggiungi il volo con scalo
            flightsWithStopovers.push({
              firstFlight,
              secondFlight,
              totalPrice,
              totalDuration,
              stopoverDuration,
              stopoverCity: firstFlight.arrivalCity
            });
          }
        }
      }
    }
    
    return flightsWithStopovers;
  }

  // Metodo per ottenere tutte le compagnie aeree
  getAirlines(): Observable<Airline[]> {
    return this.http.get<Airline[]>(`${this.apiUrl}/public/airlines`)
      .pipe(
        catchError(error => {
          console.error('Errore nel recupero delle compagnie aeree:', error);
          return throwError(() => error);
        })
      );
  }

  // Metodo per cercare voli con filtri
  searchFlights(filters: FlightFilters): Observable<Flight[]> {
    let params = new HttpParams();
    
    if (filters.minPrice !== null && filters.minPrice !== undefined) {
      params = params.set('minPrice', filters.minPrice.toString());
    }
    
    if (filters.maxPrice !== null && filters.maxPrice !== undefined) {
      params = params.set('maxPrice', filters.maxPrice.toString());
    }
    
    if (filters.departureCity) {
      params = params.set('departureCity', filters.departureCity);
    }
    
    if (filters.arrivalCity) {
      params = params.set('arrivalCity', filters.arrivalCity);
    }
    
    // Se ci sono compagnie aeree selezionate, facciamo una richiesta per ogni compagnia e combiniamo i risultati
    if (filters.airlines && filters.airlines.length > 0) {
      const requests = filters.airlines.map(airlineCode => {
        return this.http.get<Flight[]>(`${this.apiUrl}/public/flights`, {
          params: params.set('airlineCode', airlineCode)
        });
      });
      
      return this.combineFlightRequests(requests);
    }
    
    return this.http.get<Flight[]>(`${this.apiUrl}/public/flights`, { params })
      .pipe(
        catchError(error => {
          console.error('Errore nella ricerca dei voli:', error);
          return throwError(() => error);
        })
      );
  }

  getFlightDetails(flightId: number): Observable<Flight | null> {
    return this.http.get<Flight>(`${this.apiUrl}/public/flights/id/${flightId}`).pipe(
      map(flight => {
        return flight;
      }),
      catchError(error => {
        console.error('Errore nel recupero dei dettagli del volo:', error);
        return throwError(() => error);
      })
    );
  }
  
  // Metodo per ottenere i dettagli di un volo con scalo
  getStopoverFlightDetails(firstFlightId: number, secondFlightId: number): Observable<FlightWithStopover | null> {
    // Ottieni entrambi i voli
    return forkJoin({
      firstFlight: this.getFlightDetails(firstFlightId),
      secondFlight: this.getFlightDetails(secondFlightId)
    }).pipe(
      map(result => {
        const { firstFlight, secondFlight } = result;
        
        // Se uno dei due voli non esiste, restituisci null
        if (!firstFlight || !secondFlight) {
          return null;
        }
        
        // Calcola il tempo di scalo (in minuti)
        const firstArrival = new Date(firstFlight.arrivalRealTime).getTime();
        const secondDeparture = new Date(secondFlight.departureRealTime).getTime();
        const stopoverDuration = (secondDeparture - firstArrival) / (1000 * 60);
        
        // Calcola la durata totale del viaggio
        const firstDeparture = new Date(firstFlight.departureRealTime).getTime();
        const secondArrival = new Date(secondFlight.arrivalRealTime).getTime();
        const totalDuration = (secondArrival - firstDeparture) / (1000 * 60);
        
        // Calcola il prezzo totale (somma dei prezzi economy)
        const totalPrice = (firstFlight.economyPrice || 0) + (secondFlight.economyPrice || 0);
        
        // Crea e restituisci il volo con scalo
        return {
          firstFlight,
          secondFlight,
          totalPrice,
          totalDuration,
          stopoverDuration,
          stopoverCity: firstFlight.arrivalCity
        };
      }),
      catchError(error => {
        console.error('Errore nel recupero dei voli con scalo:', error);
        return of(null);
      })
    );
  }
  
  private combineFlightRequests(requests: Observable<Flight[]>[]): Observable<Flight[]> {
    if (requests.length === 0) {
      return of([]);
    }
    
    if (requests.length === 1) {
      return requests[0];
    }
    
    return new Observable<Flight[]>(observer => {
      const flights: Flight[] = [];
      let completed = 0;
      
      requests.forEach(request => {
        request.subscribe({
          next: (result) => {
            flights.push(...result);
            completed++;
            
            if (completed === requests.length) {
              observer.next(flights);
              observer.complete();
            }
          },
          error: (error) => {
            console.error('Errore in una delle richieste:', error);
            completed++;
            
            if (completed === requests.length) {
              observer.next(flights);
              observer.complete();
            }
          }
        });
      });
    });
  }
}
