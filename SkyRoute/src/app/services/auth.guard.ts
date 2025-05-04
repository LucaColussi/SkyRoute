import { Injectable } from '@angular/core';
import { Router, CanActivate } from '@angular/router';
import { AuthService } from './auth.service';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { HttpClient } from '@angular/common/http';

@Injectable({
  providedIn: 'root'
})
export class AuthGuard implements CanActivate {
  
  constructor(
    private router: Router, 
    private authService: AuthService,
    private http: HttpClient
  ) {}
  
  canActivate(): Observable<boolean> {
    // Verifica se l'utente è già loggato in locale
    if (!this.authService.isLoggedIn()) {
      this.router.navigate(['/login']);
      return of(false);
    }
    
    // Verifica anche con il backend che il token sia valido
    return this.http.get<any>('http://localhost:5001/verify-token').pipe(
      map(() => {
        // Il token è valido, consenti l'accesso
        return true;
      }),
      catchError(() => {
        // Il token non è valido o è scaduto, reindirizza al login
        localStorage.removeItem('currentUser');
        this.router.navigate(['/login']);
        return of(false);
      })
    );
  }
} 