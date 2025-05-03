import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Observable, BehaviorSubject } from 'rxjs';
import { tap } from 'rxjs/operators';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private apiUrl = 'http://localhost:5001';
  private currentUserSubject = new BehaviorSubject<any>(null);
  public currentUser$ = this.currentUserSubject.asObservable();

  constructor(private http: HttpClient) {
    // Recupera l'utente dal localStorage al caricamento
    const storedUser = localStorage.getItem('currentUser');
    if (storedUser) {
      this.currentUserSubject.next(JSON.parse(storedUser));
    }
  }

  login(credentials: { email: string, password: string }): Observable<any> {
    console.log(credentials);
    return this.http.post(`${this.apiUrl}/login`, credentials, { withCredentials: true }).pipe(
      tap((response: any) => {
        // Salva l'utente nel localStorage e nell'observable
        localStorage.setItem('currentUser', JSON.stringify(response));
        this.currentUserSubject.next(response);
      })
    );
  }

  register(userData: any): Observable<any> {
    return this.http.post(`${this.apiUrl}/register`, userData, { withCredentials: true });
  }

  logout(): Observable<any> {
    return this.http.post(`${this.apiUrl}/logout`, {}, { withCredentials: true }).pipe(
      tap(() => {
        // Rimuove l'utente dal localStorage e dall'observable
        localStorage.removeItem('currentUser');
        this.currentUserSubject.next(null);
      })
    );
  }

  getCurrentUser(): Observable<any> {
    const currentUser = this.currentUserSubject.value;
    if (!currentUser || !currentUser.user) {
      return new Observable(observer => observer.error('Utente non autenticato'));
    }
    
    const params = new HttpParams().set('email', currentUser.user.email);
    
    return this.http.get(`${this.apiUrl}/get/user`, { 
      params: params,
      withCredentials: true 
    }).pipe(
      tap(user => {
        // Aggiorna l'utente corrente
        localStorage.setItem('currentUser', JSON.stringify(user));
        this.currentUserSubject.next(user);
      })
    );
  }

  isLoggedIn(): boolean {
    return !!this.currentUserSubject.value;
  }

  getUserTickets(): Observable<any[]> {
    const currentUser = this.currentUserSubject.value;
    if (!currentUser || !currentUser.user) {
      return new Observable(observer => observer.error('Utente non autenticato'));
    }
    
    const params = new HttpParams().set('email', currentUser.user.email);
    
    return this.http.get<any[]>(`${this.apiUrl}/get/tickets`, { 
      params: params,
      withCredentials: true 
    });
  }
} 