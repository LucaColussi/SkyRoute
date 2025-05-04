import { HttpHandlerFn, HttpRequest } from '@angular/common/http';

export function jwtInterceptor(req: HttpRequest<unknown>, next: HttpHandlerFn) {
  // Ottiene il token JWT dal localStorage
  const currentUserStr = localStorage.getItem('currentUser');
  if (currentUserStr) {
    try {
      const currentUser = JSON.parse(currentUserStr);
      if (currentUser && currentUser.access_token) {
        // Clona la richiesta e aggiungi l'header Authorization con il token JWT
        req = req.clone({
          setHeaders: {
            Authorization: `Bearer ${currentUser.access_token}`
          }
        });
      }
    } catch (e) {
      console.error('Errore nel parsing del currentUser dal localStorage', e);
    }
  }
  
  return next(req);
} 