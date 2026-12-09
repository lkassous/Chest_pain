import { CommonModule, DatePipe } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ProfileService } from '../core/services/profile.service';
import { User } from '../core/models/auth.models';
import { AppIconComponent } from '../shared/components/app-icon.component';

@Component({
  selector: 'app-profile',
  imports: [CommonModule, DatePipe, ReactiveFormsModule, AppIconComponent],
  templateUrl: './profile.component.html',
  styleUrl: './profile.component.scss',
})
export class ProfileComponent implements OnInit {
  private readonly profileService = inject(ProfileService);
  private readonly formBuilder = inject(FormBuilder);
  readonly form = this.formBuilder.nonNullable.group({
    firstName: ['', [Validators.required, Validators.maxLength(100)]],
    lastName: ['', [Validators.required, Validators.maxLength(100)]],
  });
  user: User | null = null;
  loading = true;
  saving = false;
  successMessage = '';
  errorMessage = '';

  ngOnInit(): void {
    this.profileService.getMe().subscribe({
      next: (user) => { this.user = user; this.form.setValue({ firstName: user.firstName, lastName: user.lastName }); this.loading = false; },
      error: () => { this.loading = false; this.errorMessage = 'Impossible de charger votre profil.'; },
    });
  }

  save(): void {
    if (this.form.invalid || this.saving) { this.form.markAllAsTouched(); return; }
    this.saving = true;
    this.successMessage = '';
    this.errorMessage = '';
    this.profileService.updateProfile(this.form.getRawValue()).subscribe({
      next: (user) => { this.user = user; this.saving = false; this.successMessage = 'Profil mis à jour.'; },
      error: (error: HttpErrorResponse) => {
        this.saving = false;
        this.errorMessage = error.status === 0 ? 'Impossible de contacter le serveur.' : 'La mise à jour du profil a échoué.';
      },
    });
  }
}
