import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ProfileComponent } from './profile.component';
import { ProfileService } from '../core/services/profile.service';
import { User } from '../core/models/auth.models';

describe('ProfileComponent', () => {
  let fixture: ComponentFixture<ProfileComponent>;
  let component: ProfileComponent;
  let profileService: jasmine.SpyObj<ProfileService>;
  const user: User = { id: 'user-id', firstName: 'Nurse', lastName: 'Demo', email: 'nurse@demo.local', role: 'USER', isActive: true, createdAt: '2026-01-01T00:00:00.000Z', lastLoginAt: null };

  beforeEach(async () => {
    profileService = jasmine.createSpyObj<ProfileService>('ProfileService', ['getMe', 'updateProfile']);
    profileService.getMe.and.returnValue(of(user));
    profileService.updateProfile.and.returnValue(of({ ...user, firstName: 'Updated' }));
    await TestBed.configureTestingModule({ imports: [ProfileComponent], providers: [{ provide: ProfileService, useValue: profileService }] }).compileComponents();
    fixture = TestBed.createComponent(ProfileComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('loads the profile and updates its editable names', () => {
    expect(component.form.getRawValue()).toEqual({ firstName: 'Nurse', lastName: 'Demo' });
    component.form.setValue({ firstName: 'Updated', lastName: 'Demo' });
    component.save();
    fixture.detectChanges();
    expect(profileService.updateProfile).toHaveBeenCalledWith({ firstName: 'Updated', lastName: 'Demo' });
    expect((fixture.nativeElement.textContent as string)).toContain('Profil mis à jour.');
  });
});
