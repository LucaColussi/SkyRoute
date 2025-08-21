import { Injectable } from '@angular/core';
import { CanActivate, Router, UrlTree } from '@angular/router';
import { Observable, of } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class AdminGuard implements CanActivate {
  constructor(private router: Router) {}

  canActivate(): Observable<boolean | UrlTree> {
    try {
      const stored = localStorage.getItem('currentUser');
      if (!stored) return of(this.router.parseUrl('/login'));
      const parsed = JSON.parse(stored);
      // Prefer server-provided user object
      const user = parsed?.user || parsed;
      const email = user?.email || user?.user?.email;
      const isAdmin = user?.isAdmin === true || user?.user?.isAdmin === true;
      const isAirline = (user?.type === 'airline') === true;

      if (isAdmin || email === 'admin@gmail.com') {
        return of(true);
      }
      // Se è un utente airline e tenta di accedere al pannello admin, mandalo alla sua dashboard
      if (isAirline) {
        return of(this.router.parseUrl('/airline-dashboard'));
      }
    } catch (_) {}
    return of(this.router.parseUrl('/login'));
  }
}

