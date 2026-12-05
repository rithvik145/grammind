import { ApplicationConfig, provideZoneChangeDetection } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { routes } from './app.routes';
import { apiBaseInterceptor, cacheInterceptor, clientIdInterceptor, liteInterceptor } from './core/interceptors';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes, withComponentInputBinding()),
    // apiBaseInterceptor stays last: the others match on the "/api/..." path before it adds the backend address
    provideHttpClient(withInterceptors([clientIdInterceptor, liteInterceptor, cacheInterceptor, apiBaseInterceptor])),
  ],
};
