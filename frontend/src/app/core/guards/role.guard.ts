import { inject } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../auth/auth.service';
import { UserRole } from '../models/auth.models';

export const roleGuard: CanActivateFn = (route: ActivatedRouteSnapshot) => {
  const user = inject(AuthService).currentUserSnapshot;
  const router = inject(Router);
  const allowedRoles = (route.data['roles'] ?? []) as UserRole[];
  return user && allowedRoles.includes(user.role) ? true : router.createUrlTree(['/']);
};
