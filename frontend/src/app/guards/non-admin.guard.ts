import { Injectable } from '@angular/core';
import { CanActivate, Router, UrlTree, ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { Observable, of } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class NonAdminGuard implements CanActivate {
  constructor(private router: Router) {}

  canActivate(route: ActivatedRouteSnapshot, state: RouterStateSnapshot): Observable<boolean | UrlTree> {
    try {
      const stored = localStorage.getItem('currentUser');
      if (!stored) return of(true); // Utente non loggato: può accedere
      const parsed = JSON.parse(stored);
      const user = parsed?.user || parsed;
      const email = user?.email || user?.user?.email;
      const isAdmin = user?.isAdmin === true || user?.user?.isAdmin === true;
      const isAirline = (user?.type === 'airline') === true;

      // Se admin (o email admin di fallback), reindirizza sempre a /panel
      if (isAdmin || email === 'admin@gmail.com') {
        return of(this.router.parseUrl('/panel'));
      }

      // Se airline, reindirizza alla dashboard delle compagnie
      if (isAirline) {
        // Consenti l'accesso alla propria dashboard e alla pagina di primo login per cambio password
        const allowedForAirline = ['/airline-dashboard', '/first-login-password-change'];
        if (allowedForAirline.includes(state.url)) {
          return of(true);
        }
        return of(this.router.parseUrl('/airline-dashboard'));
      }
    } catch (_) {}
    return of(true);
  }
}
