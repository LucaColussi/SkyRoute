import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, BehaviorSubject, of, throwError } from 'rxjs';
import { tap, map, catchError } from 'rxjs/operators';
import { Router } from '@angular/router';
import { environment } from '../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private apiUrl = environment.apiUrl;
  private currentUserSubject = new BehaviorSubject<any>(null);
  public currentUser$ = this.currentUserSubject.asObservable();
  private tokenKey = 'auth_token';
  private userKey = 'current_user';

  constructor(
    private http: HttpClient,
    private router: Router
  ) {
    // Recupera l'utente dal localStorage al caricamento
    const storedUser = localStorage.getItem('currentUser');
    if (storedUser) {
      this.currentUserSubject.next(JSON.parse(storedUser));
    }
  }

  login(credentials: { email: string, password: string }): Observable<any> {
    console.log(credentials);
    return this.http.post(`${this.apiUrl}/login`, credentials).pipe(
      tap((response: any) => {
        // Salva l'utente e il token nel localStorage
        localStorage.setItem('currentUser', JSON.stringify(response));
        // Salva separatamente il token di accesso
        if (response && response.access_token) {
          localStorage.setItem(this.tokenKey, response.access_token);
        }
        this.currentUserSubject.next(response);
      })
    );
  }

  register(userData: any): Observable<any> {
    return this.http.post(`${this.apiUrl}/register`, userData).pipe(
      tap((response: any) => {
        // Se la registrazione include già un token, salviamo l'utente
        if (response && response.access_token) {
          localStorage.setItem('currentUser', JSON.stringify(response));
          this.currentUserSubject.next(response);
        }
      })
    );
  }

  registerAirline(airlineData: any): Observable<any> {
    return this.http.post(`${this.apiUrl}/register-airline`, airlineData);
  }

  logout(): void {
    // Con JWT non è necessario un endpoint di logout, basta rimuovere il token
    localStorage.removeItem('currentUser');
  // Rimuove anche il token persistito separatamente
  try { localStorage.removeItem(this.tokenKey); } catch (_) {}
    this.currentUserSubject.next(null);
  }

  getCurrentUser(): Observable<any> {
    // Il token JWT è già incluso nell'header tramite l'interceptor
    return this.http.get(`${this.apiUrl}/get/user`).pipe(
      tap(user => {
        // Aggiorna i dati dell'utente ma mantieni il token
        const currentUser = this.currentUserSubject.value;
        if (currentUser && currentUser.access_token) {
          const updatedUser = {
            user: user,
            access_token: currentUser.access_token
          };
          localStorage.setItem('currentUser', JSON.stringify(updatedUser));
          this.currentUserSubject.next(updatedUser);
        }
      })
    );
  }

  isLoggedIn(): boolean {
    const currentUser = this.currentUserSubject.value;
    return !!(currentUser && currentUser.access_token);
  }

  getCurrentUserFromStorage(): any {
    const storedUser = localStorage.getItem('currentUser');
    if (storedUser) {
      return JSON.parse(storedUser);
    }
    return null;
  }

  getUserTickets(): Observable<any[]> {
    console.log('🎫 AuthService.getUserTickets() chiamato');
    console.log('🎫 URL API:', `${this.apiUrl}/get/tickets`);
    
    // Il token JWT è già incluso nell'header tramite l'interceptor
    return this.http.get<any>(`${this.apiUrl}/get/tickets`).pipe(
      map(response => {
        console.log('🎫 RISPOSTA RAW dal backend (AuthService):', response);
        console.log('🎫 Tipo di risposta:', typeof response);
        
        // Estrai l'array dei biglietti dalla risposta
        const tickets = response.tickets || [];
        console.log('🎫 Biglietti estratti dalla risposta:', tickets);
        console.log('🎫 Numero di biglietti estratti:', tickets.length);
        
        // Aggiungi informazioni mancanti sui voli
        const processedTickets = tickets.map((ticket: any) => {
          console.log('🎫 Processando biglietto:', ticket);

          // Preserva flight/airline/airplane del backend se presenti; usa fallback solo se mancanti
          const flightFromBackend = ticket.flight || {};

          const airline = flightFromBackend.airline || {
            name: this.getAirlineNameFromCode(
              (flightFromBackend.flightCode || ticket.flightCode || '').substring(0, 2) || 'XX'
            ),
            iataCode: (flightFromBackend.flightCode || ticket.flightCode || '').substring(0, 2) || 'XX'
          };

          const airplane = flightFromBackend.airplane || {
            registration: 'Informazione non disponibile',
            model: this.getAirplaneModelFromFlightCode(
              flightFromBackend.flightCode || ticket.flightCode || ''
            ),
          };

          const flight = {
            flightCode: flightFromBackend.flightCode || ticket.flightCode || 'N/A',
            departureRealTime: flightFromBackend.departureRealTime,
            arrivalRealTime: flightFromBackend.arrivalRealTime,
            route: flightFromBackend.route || undefined,
            airline,
            airplane
          };

          // Se il posto non ha un ID, assegna un valore fittizio (solo client-side)
          const seat = ticket.seat
            ? { ...ticket.seat, id: ticket.seat.id || Math.floor(Math.random() * 1000) }
            : null;

          return {
            ...ticket,
            flight,
            seat
          };
        });
        
        console.log('🎫 Biglietti dopo elaborazione (AuthService):', processedTickets);
        console.log('🎫 Numero finale di biglietti (AuthService):', processedTickets.length);
        
        return processedTickets;
      }),
      catchError(error => {
        console.error('💥 ERRORE durante il recupero dei biglietti (AuthService):', error);
        console.error('💥 Status code:', error.status);
        console.error('💥 Messaggio:', error.message);
        console.error('💥 Errore completo:', JSON.stringify(error, null, 2));
        // Ritorna un array vuoto in caso di errore
        return of([]);
      })
    );
  }

  // Metodo di utilità per ottenere il nome della compagnia aerea dal codice
  private getAirlineNameFromCode(code: string): string {
    const airlines: {[key: string]: string} = {
      'AI': 'Air Italia',
      'EW': 'Euro Wings',
      'GA': 'Global Air',
      // Aggiungi altre compagnie aeree secondo necessità
    };
    
    return airlines[code] || 'Compagnia Sconosciuta';
  }
  
  // Metodo di utilità per ottenere il modello dell'aereo dal codice di volo
  private getAirplaneModelFromFlightCode(flightCode: string): string {
    // In un'applicazione reale, queste informazioni verrebbero recuperate dal backend
    const firstDigit = flightCode.match(/\d/)?.[0] || '0';
    const models = [
      'Boeing 737-800',
      'Airbus A320',
      'Boeing 787 Dreamliner',
      'Airbus A330',
      'Embraer E190'
    ];
    
    // Usa il primo numero del codice volo per scegliere un modello
    return models[parseInt(firstDigit) % models.length];
  }

  // Nuovo metodo per ottenere il token
  getToken(): string {
    return localStorage.getItem(this.tokenKey) || '';
  }

  // Metodo per aggiornare le informazioni dell'utente dopo il cambio password
  refreshUserInfo(): Observable<any> {
    const token = this.getToken();
    if (!token) {
      return throwError('Token non trovato');
    }

    return this.http.get(`${this.apiUrl}/get/user`).pipe(
      tap((userResponse: any) => {
        // Aggiorna i dati dell'utente mantenendo il token
        const updatedUser = {
          user: userResponse,
          access_token: token,
          message: 'Informazioni utente aggiornate'
        };
        localStorage.setItem('currentUser', JSON.stringify(updatedUser));
        this.currentUserSubject.next(updatedUser);
      }),
      catchError((error) => {
        console.error('Errore durante l\'aggiornamento delle informazioni utente:', error);
        return throwError(error);
      })
    );
  }
}
