import { HttpHandlerFn, HttpRequest } from '@angular/common/http';

export function jwtInterceptor(req: HttpRequest<unknown>, next: HttpHandlerFn) {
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
      
      if (currentUser && currentUser.access_token) {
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
  
  console.log('Final request headers:', req.headers.keys());
  return next(req);
} 