import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth.service';
import { TokenService } from '../auth/token.service';

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const tokenService = inject(TokenService);
  const authService = inject(AuthService);
  const router = inject(Router);
  const isBackendRequest = request.url.startsWith(environment.apiUrl);
  const isPublicChatRequest = request.url === `${environment.apiUrl}/chat/public`;
  const token = tokenService.getToken();
  const authenticatedRequest = isBackendRequest && !isPublicChatRequest && token
    ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
    : request;

  return next(authenticatedRequest).pipe(
    catchError((error: HttpErrorResponse) => {
      if (isBackendRequest && error.status === 401) {
        authService.logout();
        const isProtectedArea = router.url.startsWith('/admin') || router.url.startsWith('/profile');
        if (isProtectedArea && !router.url.startsWith('/admin/login')) {
          void router.navigate(['/admin/login']);
        }
      }
      return throwError(() => error);
    }),
  );
};
