import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { environment } from '../../environments/environment';

export interface City {
  id: number;
  name: string;
  code?: string;
  airportName?: string | null;
}

@Injectable({
  providedIn: 'root'
})
export class CityService {
  private apiUrl = environment.apiUrl || 'http://localhost:5001';
  private cities: City[] = [];

  constructor(private http: HttpClient) {}

  getCities(): Observable<City[]> {
    return this.http.get<City[]>(`${this.apiUrl}/public/cities`)
      .pipe(
        catchError(error => {
          console.error('Errore nel recupero delle città:', error);
          // Restituisci array vuoto in caso di errore, non città di fallback
          return of([]);
        })
      );
  }

  searchCities(query: string): Observable<City[]> {
    if (!query || query.length < 1) {
      return this.getCities();
    }

    return this.http.get<City[]>(`${this.apiUrl}/public/cities?search=${encodeURIComponent(query)}`)
      .pipe(
        catchError(error => {
          console.error('Errore nella ricerca delle città:', error);
          // Restituisci array vuoto in caso di errore, non città di fallback
          return of([]);
        })
      );
  }
}
