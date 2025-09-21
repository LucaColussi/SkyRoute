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
    if (!this.authService.isLoggedIn()) {
      this.router.navigate(['/login']);
      return of(false);
    }
    
    return this.http.get<any>('http://localhost:5001/verify-token').pipe(
      map(() => {
        //Token valdo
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