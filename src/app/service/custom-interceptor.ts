import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, switchMap, throwError } from 'rxjs';
import { AuthService } from '../services/AuthService';
import { environment } from '../../environments/environment';

// These calls must never carry the access token or trigger a refresh (that would loop)
const AUTH_FREE = ['/User/login', '/User/register', '/User/refresh-token', '/User/forgot-password', '/User/reset-password'];

/**
 * 1. Adds "Authorization: Bearer <token>" to every call to OUR API.
 * 2. If the API answers 401 (token expired), gets a new token with the refresh token and retries once.
 * 3. If that also fails, the session is over: clear tokens and go to /login.
 */
export const customInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  const isOurApi = req.url.startsWith(environment.apiUrl);
  const isAuthFree = AUTH_FREE.some(p => req.url.includes(p));
  if (!isOurApi || isAuthFree) return next(req);

  return next(withToken(req, auth.getAccessToken())).pipe(
    catchError((err: unknown) => {
      if (!(err instanceof HttpErrorResponse) || err.status !== 401) return throwError(() => err);

      return auth.refresh().pipe(
        switchMap(newToken => next(withToken(req, newToken))),
        catchError(refreshErr => {
          auth.clearTokens();
          router.navigate(['/login'], { queryParams: { returnUrl: router.url } });
          return throwError(() => refreshErr instanceof HttpErrorResponse ? refreshErr : err);
        }),
      );
    }),
  );
};

function withToken(req: HttpRequest<unknown>, token: string | null): HttpRequest<unknown> {
  return token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;
}
