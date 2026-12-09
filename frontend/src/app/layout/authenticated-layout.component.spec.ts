import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';
import { provideRouter } from '@angular/router';
import { AuthenticatedLayoutComponent } from './authenticated-layout.component';
import { AuthService } from '../core/auth/auth.service';

describe('AuthenticatedLayoutComponent', () => {
  let fixture: ComponentFixture<AuthenticatedLayoutComponent>;
  const currentUser = new BehaviorSubject<{ firstName: string; lastName: string; role: 'USER' | 'ADMIN' } | null>({ firstName: 'Nurse', lastName: 'Demo', role: 'USER' });

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AuthenticatedLayoutComponent],
      providers: [provideRouter([]), { provide: AuthService, useValue: { currentUser: currentUser.asObservable(), logout: () => undefined } }],
    }).compileComponents();
    fixture = TestBed.createComponent(AuthenticatedLayoutComponent);
  });

  it('hides administration links for USER and shows them for ADMIN', () => {
    fixture.detectChanges();
    expect((fixture.nativeElement.textContent as string)).not.toContain('Dashboard');
    currentUser.next({ firstName: 'Admin', lastName: 'Demo', role: 'ADMIN' });
    fixture.detectChanges();
    expect((fixture.nativeElement.textContent as string)).toContain('Dashboard');
    expect((fixture.nativeElement.textContent as string)).toContain('Utilisateurs');
    expect((fixture.nativeElement.textContent as string)).toContain('Audit');
  });
});
