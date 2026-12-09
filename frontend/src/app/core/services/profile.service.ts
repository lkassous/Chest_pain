import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth.service';
import { User } from '../models/auth.models';

export interface UpdateProfileRequest {
  firstName: string;
  lastName: string;
}

@Injectable({ providedIn: 'root' })
export class ProfileService {
  constructor(private readonly http: HttpClient, private readonly authService: AuthService) {}

  getMe(): Observable<User> {
    return this.http.get<User>(`${environment.apiUrl}/users/me`).pipe(
      tap((user) => this.authService.updateCurrentUser(user)),
    );
  }

  updateProfile(payload: UpdateProfileRequest): Observable<User> {
    return this.http.patch<User>(`${environment.apiUrl}/users/me`, payload).pipe(
      tap((user) => this.authService.updateCurrentUser(user)),
    );
  }
}
