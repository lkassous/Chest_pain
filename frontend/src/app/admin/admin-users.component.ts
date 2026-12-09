import { CommonModule, DatePipe } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { AdminUser } from '../core/models/admin.models';
import { AuthService } from '../core/auth/auth.service';
import { AdminService } from '../core/services/admin.service';
import { AppIconComponent } from '../shared/components/app-icon.component';

@Component({ selector: 'app-admin-users', imports: [CommonModule, DatePipe, AppIconComponent], templateUrl: './admin-users.component.html', styleUrl: './admin-users.component.scss' })
export class AdminUsersComponent implements OnInit {
  private readonly adminService = inject(AdminService);
  private readonly authService = inject(AuthService);
  users: AdminUser[] = [];
  loading = true;
  errorMessage = '';
  updatingUserId: string | null = null;

  ngOnInit(): void { this.loadUsers(); }

  changeStatus(user: AdminUser): void {
    if (this.updatingUserId) return;
    const action = user.isActive ? 'désactiver' : 'activer';
    if (!window.confirm(`Voulez-vous ${action} le compte de ${user.email} ?`)) return;
    this.updatingUserId = user.id;
    const request = user.isActive ? this.adminService.deactivateUser(user.id) : this.adminService.activateUser(user.id);
    request.subscribe({
      next: (updatedUser) => { this.users = this.users.map((item) => item.id === updatedUser.id ? updatedUser : item); this.updatingUserId = null; },
      error: () => { this.updatingUserId = null; this.errorMessage = 'La modification du statut a échoué.'; },
    });
  }

  isCurrentAdmin(user: AdminUser): boolean { return this.authService.currentUserSnapshot?.id === user.id; }

  private loadUsers(): void {
    this.adminService.getUsers().subscribe({
      next: (users) => { this.users = users; this.loading = false; },
      error: () => { this.loading = false; this.errorMessage = 'Impossible de charger les utilisateurs.'; },
    });
  }
}
