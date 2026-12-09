import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router } from '@angular/router';
import { roleGuard } from './role.guard';
import { AuthService } from '../auth/auth.service';

describe('roleGuard', () => {
  it('redirects a USER away from an ADMIN route', () => {
    const router = { createUrlTree: jasmine.createSpy().and.returnValue('redirect-to-home') };
    TestBed.configureTestingModule({ providers: [
      { provide: Router, useValue: router },
      { provide: AuthService, useValue: { currentUserSnapshot: { role: 'USER' } } },
    ] });
    const route = { data: { roles: ['ADMIN'] } } as unknown as ActivatedRouteSnapshot;
    TestBed.runInInjectionContext(() => roleGuard(route, {} as never));
    expect(router.createUrlTree).toHaveBeenCalledWith(['/']);
  });
});
