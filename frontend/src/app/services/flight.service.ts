import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, of, forkJoin } from 'rxjs';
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

  constructor(private http: HttpClient) { 
    console.log('🛫 FlightService constructor');
    console.log('🌐 API URL configurato:', this.apiUrl);
    console.log('🔧 Environment:', environment);
  }

  // Metodo per ottenere tutti i voli disponibili
  getFlights(): Observable<Flight[]> {
    return this.http.get<Flight[]>(`${this.apiUrl}/public/flights`)
      .pipe(
        catchError(error => {
          console.error('Errore nel recupero dei voli:', error);
          // In caso di errore, restituiamo dati di esempio
          return this.getFallbackFlights();
        })
      );
  }

  // Metodo per calcolare i voli con scali
  calculateFlightsWithStopovers(flights: Flight[]): FlightWithStopover[] {
    const flightsWithStopovers: FlightWithStopover[] = [];
    
    // Iteriamo su tutti i voli possibili come primo volo
    for (let i = 0; i < flights.length; i++) {
      const firstFlight = flights[i];
      
      // Iteriamo su tutti i voli possibili come secondo volo
      for (let j = 0; j < flights.length; j++) {
        if (i === j) continue; // Salta lo stesso volo
        
        const secondFlight = flights[j];
        
        // Controlla se il secondo volo parte dalla città di arrivo del primo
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
          // In caso di errore, restituiamo dati di esempio
          return this.getFallbackAirlines();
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
      // Facciamo una richiesta separata per ogni compagnia aerea
      const requests = filters.airlines.map(airlineCode => {
        return this.http.get<Flight[]>(`${this.apiUrl}/public/flights`, {
          params: params.set('airlineCode', airlineCode)
        });
      });
      
      // Combiniamo i risultati
      return this.combineFlightRequests(requests);
    }
    
    // Se non ci sono compagnie aeree selezionate, facciamo una singola richiesta
    return this.http.get<Flight[]>(`${this.apiUrl}/public/flights`, { params })
      .pipe(
        catchError(error => {
          console.error('Errore nella ricerca dei voli:', error);
          // In caso di errore, filtriamo i dati di esempio localmente
          return this.searchFallbackFlights(filters);
        })
      );
  }

  // Metodo per ottenere i dettagli di un volo specifico
  getFlightDetails(flightId: number): Observable<Flight | null> {
    console.log('🛫 FlightService.getFlightDetails chiamato con ID:', flightId);
    console.log('🌐 URL API:', `${this.apiUrl}/public/flights/id/${flightId}`);
    
    // Prima proviamo a cercare dal backend
    return this.http.get<Flight>(`${this.apiUrl}/public/flights/id/${flightId}`).pipe(
      map(flight => {
        console.log('✅ Risposta ricevuta dal backend per flight ID', flightId, ':', flight);
        return flight;
      }),
      catchError(error => {
        console.error('💥 Errore nel recupero del volo dal backend:', error);
        console.error('💥 Status code:', error.status);
        console.error('💥 Messaggio errore:', error.message);
        console.log('🔄 Tentativo di recupero dai dati locali...');
        
        // Se il backend fallisce, proviamo con i dati locali
        return this.getFlights().pipe(
          map(flights => {
            const foundFlight = flights.find(flight => flight.id === flightId) || null;
            console.log('🔍 Ricerca nei dati locali per ID', flightId, ':', foundFlight);
            return foundFlight;
          })
        );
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
  
  // Metodo di utility per combinare più richieste di voli
  private combineFlightRequests(requests: Observable<Flight[]>[]): Observable<Flight[]> {
    if (requests.length === 0) {
      return of([]);
    }
    
    // Se c'è una sola richiesta, la restituiamo direttamente
    if (requests.length === 1) {
      return requests[0];
    }
    
    // Altrimenti, combiniamo i risultati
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
  
  // Metodo per filtrare i voli di fallback
  private searchFallbackFlights(filters: FlightFilters): Observable<Flight[]> {
    return this.getFallbackFlights().pipe(
      map(flights => {
        return flights.filter(flight => {
          let match = true;
          
          // Filtro per compagnia aerea
          if (filters.airlines && filters.airlines.length > 0) {
            match = match && !!flight.airline && filters.airlines.includes(flight.airline.iataCode);
          }
          
          // Filtro per prezzo
          if (filters.minPrice !== null && filters.minPrice !== undefined) {
            match = match && (flight.economyPrice !== undefined && flight.economyPrice >= filters.minPrice);
          }
          
          if (filters.maxPrice !== null && filters.maxPrice !== undefined) {
            match = match && (flight.economyPrice !== undefined && flight.economyPrice <= filters.maxPrice);
          }
          
          // Filtro per città di partenza
          if (filters.departureCity) {
            match = match && flight.departureCity.toLowerCase().includes(filters.departureCity.toLowerCase());
          }
          
          // Filtro per città di arrivo
          if (filters.arrivalCity) {
            match = match && flight.arrivalCity.toLowerCase().includes(filters.arrivalCity.toLowerCase());
          }
          
          return match;
        });
      })
    );
  }

  // Metodo per ottenere dati di fallback per i voli
  private getFallbackFlights(): Observable<Flight[]> {
    return of([
      {
        id: 1,
        flightCode: 'AI123',
        departureRealTime: '2023-05-07T08:45:00',
        arrivalRealTime: '2023-05-07T13:20:00',
        departureCity: 'PRG',
        arrivalCity: 'OLB',
        economyPrice: 224,
        airline: {
          name: 'Air Italia',
          iataCode: 'AI'
        }
      },
      {
        id: 2,
        flightCode: 'RY456',
        departureRealTime: '2023-05-07T10:00:00',
        arrivalRealTime: '2023-05-07T16:10:00',
        departureCity: 'PRG',
        arrivalCity: 'OLB',
        economyPrice: 189,
        airline: {
          name: 'Ryanair',
          iataCode: 'RY'
        }
      },
      {
        id: 3,
        flightCode: 'EW789',
        departureRealTime: '2023-05-07T14:20:00',
        arrivalRealTime: '2023-05-07T18:45:00',
        departureCity: 'PRG',
        arrivalCity: 'OLB',
        economyPrice: 210,
        airline: {
          name: 'Euro Wings',
          iataCode: 'EW'
        }
      },
      {
        id: 4,
        flightCode: 'GA456',
        departureRealTime: '2023-05-07T11:30:00',
        arrivalRealTime: '2023-05-07T15:45:00',
        departureCity: 'PRG',
        arrivalCity: 'OLB',
        economyPrice: 195,
        airline: {
          name: 'Global Air',
          iataCode: 'GA'
        }
      },
      // Aggiungiamo voli di esempio con possibili scali
      {
        id: 5,
        flightCode: 'LH234',
        departureRealTime: '2023-05-07T09:00:00',
        arrivalRealTime: '2023-05-07T11:00:00',
        departureCity: 'PRG',
        arrivalCity: 'FCO', // Roma
        economyPrice: 120,
        airline: {
          name: 'Lufthansa',
          iataCode: 'LH'
        }
      },
      {
        id: 6,
        flightCode: 'IB567',
        departureRealTime: '2023-05-07T14:00:00', // 3 ore dopo l'arrivo a Roma
        arrivalRealTime: '2023-05-07T15:30:00',
        departureCity: 'FCO', // Roma
        arrivalCity: 'OLB',
        economyPrice: 110,
        airline: {
          name: 'Iberia',
          iataCode: 'IB'
        }
      },
      {
        id: 7,
        flightCode: 'BA891',
        departureRealTime: '2023-05-07T09:30:00',
        arrivalRealTime: '2023-05-07T11:15:00',
        departureCity: 'PRG',
        arrivalCity: 'MXP', // Milano
        economyPrice: 130,
        airline: {
          name: 'British Airways',
          iataCode: 'BA'
        }
      },
      {
        id: 8,
        flightCode: 'AZ345',
        departureRealTime: '2023-05-07T14:30:00', // 3+ ore dopo l'arrivo a Milano
        arrivalRealTime: '2023-05-07T16:00:00',
        departureCity: 'MXP', // Milano
        arrivalCity: 'OLB',
        economyPrice: 90,
        airline: {
          name: 'Alitalia',
          iataCode: 'AZ'
        }
      }
    ]);
  }

  // Metodo per ottenere dati di fallback per le compagnie aeree
  private getFallbackAirlines(): Observable<Airline[]> {
    return of([
      {
        id: 1,
        name: 'Air Italia',
        iataCode: 'AI',
        country: 'Italia'
      },
      {
        id: 2,
        name: 'Ryanair',
        iataCode: 'RY',
        country: 'Irlanda'
      },
      {
        id: 3,
        name: 'Euro Wings',
        iataCode: 'EW',
        country: 'Germania'
      },
      {
        id: 4,
        name: 'Global Air',
        iataCode: 'GA',
        country: 'Francia'
      },
      {
        id: 5,
        name: 'Lufthansa',
        iataCode: 'LH',
        country: 'Germania'
      },
      {
        id: 6,
        name: 'Iberia',
        iataCode: 'IB',
        country: 'Spagna'
      },
      {
        id: 7,
        name: 'British Airways',
        iataCode: 'BA',
        country: 'Regno Unito'
      },
      {
        id: 8,
        name: 'Alitalia',
        iataCode: 'AZ',
        country: 'Italia'
      }
    ]);
  }
}
