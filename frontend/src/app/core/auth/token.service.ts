import { Injectable } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class TokenService {
  private readonly storageKey = 'chest-pain-assistant.access-token';

  /**
   * The MVP backend uses Bearer JWTs. For a production deployment with stronger
   * XSS resistance, an HttpOnly secure-cookie session strategy should be assessed.
   */
  getToken(): string | null {
    return localStorage.getItem(this.storageKey);
  }

  setToken(token: string): void {
    localStorage.setItem(this.storageKey, token);
  }

  clearToken(): void {
    localStorage.removeItem(this.storageKey);
  }
}
