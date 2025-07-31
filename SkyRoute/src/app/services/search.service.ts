import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

export interface SearchParams {
  from?: string;
  to?: string;
  departureDate?: string;
  returnDate?: string;
  passengers: number;
  class: 'economy' | 'business' | 'first';
}

@Injectable({
  providedIn: 'root'
})
export class SearchService {
  private searchParamsSubject = new BehaviorSubject<SearchParams | null>(null);
  public searchParams$ = this.searchParamsSubject.asObservable();

  constructor() {}

  setSearchParams(params: SearchParams): void {
    this.searchParamsSubject.next(params);
    // Salva anche in localStorage per persistenza
    localStorage.setItem('searchParams', JSON.stringify(params));
  }

  getSearchParams(): SearchParams | null {
    // Prima prova a recuperare dai BehaviorSubject
    const current = this.searchParamsSubject.value;
    if (current) {
      return current;
    }

    // Se non presente, prova dal localStorage
    const stored = localStorage.getItem('searchParams');
    if (stored) {
      try {
        const params = JSON.parse(stored);
        this.searchParamsSubject.next(params);
        return params;
      } catch (error) {
        console.error('Errore nel parsing dei parametri di ricerca:', error);
      }
    }

    return null;
  }

  clearSearchParams(): void {
    this.searchParamsSubject.next(null);
    localStorage.removeItem('searchParams');
  }

  hasSearchParams(): boolean {
    return this.getSearchParams() !== null;
  }
}
