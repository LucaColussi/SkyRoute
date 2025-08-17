import { ApplicationConfig, LOCALE_ID } from '@angular/core';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { jwtInterceptor } from './services/jwt-interceptor';
import { registerLocaleData } from '@angular/common';
import localeIt from '@angular/common/locales/it';

// Register Italian locale for correct number/currency/date formatting
registerLocaleData(localeIt);

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(routes),
  provideHttpClient(withInterceptors([jwtInterceptor])),
  { provide: LOCALE_ID, useValue: 'it-IT' }
  ]
};
