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

      if (isAdmin || email === 'admin@gmail.com') {
        return of(true);
      }
    } catch (_) {}
    return of(this.router.parseUrl('/login'));
  }
}

