import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, finalize, map, shareReplay, tap } from 'rxjs';
import { environment } from '../../environments/environment';

export interface TokenResponse { accessToken: string; refreshToken: string; }

export interface RegisterRequest {
  fullName: string;
  phoneNumber: string;
  username: string;      // the email
  password: string;
}

/** What we read out of the JWT (the API puts these claims in AuthService.CreateToken). */
export interface Session {
  userId: string;
  username: string;
  role: string;
  expiresAt: number;     // ms since epoch
}

const ACCESS_KEY = 'accessToken';
const REFRESH_KEY = 'refreshToken';

// .NET writes ClaimTypes.* as long URIs; short names are a fallback in case that ever changes
const CLAIM = {
  id: ['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier', 'nameid', 'sub'],
  name: ['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name', 'unique_name', 'name'],
  role: ['http://schemas.microsoft.com/ws/2008/06/identity/claims/role', 'role'],
};

/**
 * The one place that knows about login state: calls the auth endpoints, stores the tokens,
 * and exposes who is logged in. Components, the guards and the interceptor all use this.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  private router = inject(Router);
  private apiUrl = `${environment.apiUrl}/User`;

  private accessToken = signal<string | null>(localStorage.getItem(ACCESS_KEY));
  private refreshInFlight$: Observable<string> | null = null;

  /** Decoded token, or null when logged out. */
  readonly session = computed(() => decodeToken(this.accessToken()));
  readonly role = computed(() => this.session()?.role ?? null);
  readonly isAdmin = computed(() => this.role() === 'Admin');

  /** Logged in = we have a token that's still valid, or one we can renew with the refresh token. */
  isLoggedIn(): boolean {
    const s = this.session();
    if (!s) return false;
    return s.expiresAt > Date.now() || !!localStorage.getItem(REFRESH_KEY);
  }

  getAccessToken(): string | null {
    return this.accessToken();
  }

  // ───────── API calls ─────────

  login(username: string, password: string): Observable<void> {
    return this.http.post<TokenResponse>(`${this.apiUrl}/login`, { username: username.trim(), password })
      .pipe(tap(t => this.storeTokens(t)), map(() => void 0));
  }

  register(data: RegisterRequest): Observable<unknown> {
    return this.http.post(`${this.apiUrl}/register`, {
      ...data,
      fullName: data.fullName.trim(),
      username: data.username.trim(),
    });
  }

  forgotPassword(email: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.apiUrl}/forgot-password`, { email: email.trim() });
  }

  resetPassword(email: string, token: string, newPassword: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.apiUrl}/reset-password`, { email, token, newPassword });
  }

  /**
   * Gets a new access token with the refresh token. If several requests get a 401 at the same time,
   * they all wait for this ONE refresh call instead of each starting their own.
   */
  refresh(): Observable<string> {
    if (this.refreshInFlight$) return this.refreshInFlight$;

    const refreshToken = localStorage.getItem(REFRESH_KEY);
    const userId = this.session()?.userId;             // readable even from an expired token
    if (!refreshToken || !userId) {
      return new Observable<string>(sub => sub.error(new Error('No refresh token')));
    }

    this.refreshInFlight$ = this.http
      .post<TokenResponse>(`${this.apiUrl}/refresh-token`, { userId, refreshToken })
      .pipe(
        tap(t => this.storeTokens(t)),
        map(t => t.accessToken),
        finalize(() => (this.refreshInFlight$ = null)),
        shareReplay(1),
      );
    return this.refreshInFlight$;
  }

  /** Clears the tokens (and tells the API to revoke the refresh token), then goes to /login. */
  logout(returnUrl?: string): void {
    if (this.accessToken()) {
      // Fire-and-forget: even if it fails, the user is logged out on this device
      this.http.post(`${this.apiUrl}/logout`, {}).subscribe({ error: () => {} });
    }
    this.clearTokens();
    this.router.navigate(['/login'], { queryParams: returnUrl ? { returnUrl } : {} });
  }

  /** Clears local state only (used when the session is already dead, e.g. refresh failed). */
  clearTokens(): void {
    localStorage.removeItem(ACCESS_KEY);
    localStorage.removeItem(REFRESH_KEY);
    this.accessToken.set(null);
  }

  private storeTokens(t: TokenResponse): void {
    localStorage.setItem(ACCESS_KEY, t.accessToken);
    localStorage.setItem(REFRESH_KEY, t.refreshToken);
    this.accessToken.set(t.accessToken);
  }
}

function decodeToken(token: string | null): Session | null {
  if (!token) return null;
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = JSON.parse(decodeURIComponent(
      atob(payload).split('').map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)).join('')));
    const pick = (keys: string[]) => keys.map(k => json[k]).find(v => v != null);
    const role = pick(CLAIM.role);
    return {
      userId: pick(CLAIM.id) ?? '',
      username: pick(CLAIM.name) ?? '',
      role: Array.isArray(role) ? role[0] : role ?? '',
      expiresAt: (json.exp ?? 0) * 1000,
    };
  } catch {
    return null;                                    // malformed token → treat as logged out
  }
}
