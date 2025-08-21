import { HttpErrorResponse, HttpHandlerFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { AuthService } from './auth.service';
import { catchError, switchMap, throwError } from 'rxjs';

export function jwtInterceptor(req: HttpRequest<unknown>, next: HttpHandlerFn) {
  const authService = inject(AuthService);
  console.log('=== JWT INTERCEPTOR DEBUG ===');
  console.log('Request URL:', req.url);
  console.log('Request method:', req.method);
  
  // Ottiene il token JWT dal localStorage
  const currentUserStr = localStorage.getItem('currentUser');
  console.log('Current user string:', currentUserStr);
  
  if (currentUserStr) {
    try {
      const currentUser = JSON.parse(currentUserStr);
      console.log('Parsed user:', currentUser);
      
      if (currentUser && currentUser.access_token && !req.headers.has('Authorization')) {
        console.log('Token found, adding to headers');
        console.log('Token preview:', currentUser.access_token.substring(0, 50) + '...');
        
        // Clona la richiesta e aggiungi l'header Authorization con il token JWT
        req = req.clone({
          setHeaders: {
            Authorization: `Bearer ${currentUser.access_token}`
          }
        });
        
        console.log('Updated request headers:', req.headers.get('Authorization') ? 'Authorization header added' : 'NO Authorization header');
      } else {
        console.log('No token found in currentUser');
      }
    } catch (e) {
      console.error('Errore nel parsing del currentUser dal localStorage', e);
    }
  } else {
    console.log('No currentUser in localStorage');
  }
  
  // Includi sempre i cookie (necessari per il refresh)
  if (!req.withCredentials) {
    req = req.clone({ withCredentials: true });
  }

  console.log('Final request headers:', req.headers.keys());
  return next(req).pipe(
    catchError((error: HttpErrorResponse) => {
      // Se non autorizzato, prova un refresh e ritenta una volta
      if (error.status === 401) {
        return authService.refreshAccessToken().pipe(
            switchMap((newAccess: string) => {
              if (!newAccess) {
                return throwError(() => error);
              }
              const retried = req.clone({
                setHeaders: {
                  Authorization: `Bearer ${newAccess}`
                }
              });
              return next(retried);
            }),
            catchError((refreshErr) => {
              // Refresh fallito: esci
              authService.logout();
              return throwError(() => refreshErr);
            })
          );
      }
      return throwError(() => error);
    })
  );
}
