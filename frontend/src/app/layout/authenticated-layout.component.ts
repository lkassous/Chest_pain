import { AsyncPipe, CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../core/auth/auth.service';
import { AppIconComponent } from '../shared/components/app-icon.component';

@Component({
  selector: 'app-authenticated-layout',
  imports: [CommonModule, AsyncPipe, RouterLink, RouterLinkActive, RouterOutlet, AppIconComponent],
  templateUrl: './authenticated-layout.component.html',
  styleUrl: './authenticated-layout.component.scss',
})
export class AuthenticatedLayoutComponent {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  readonly currentUser = this.authService.currentUser;
  logout(): void { this.authService.logout(); void this.router.navigate(['/']); }
}
