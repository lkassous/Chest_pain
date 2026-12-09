import { CommonModule, DatePipe } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { AuditAction, AuditLog } from '../core/models/admin.models';
import { AdminService } from '../core/services/admin.service';
import { AppIconComponent } from '../shared/components/app-icon.component';

const actionLabels: Record<AuditAction, string> = {
  LOGIN: 'Connexion',
  LOGOUT: 'Déconnexion',
  CREATE_CONVERSATION: 'Conversation créée',
  SEND_MESSAGE: 'Question envoyée',
  DELETE_CONVERSATION: 'Conversation supprimée',
  ADMIN_DISABLE_USER: 'Compte désactivé',
  ADMIN_ENABLE_USER: 'Compte activé',
};

@Component({ selector: 'app-admin-audit', imports: [CommonModule, DatePipe, AppIconComponent], templateUrl: './admin-audit.component.html', styleUrl: './admin-audit.component.scss' })
export class AdminAuditComponent implements OnInit {
  private readonly adminService = inject(AdminService);
  logs: AuditLog[] = [];
  loading = true;
  errorMessage = '';
  ngOnInit(): void {
    this.adminService.getAuditLogs().subscribe({
      next: (logs) => { this.logs = logs; this.loading = false; },
      error: () => { this.loading = false; this.errorMessage = 'Impossible de charger le journal d’audit.'; },
    });
  }
  actionLabel(action: AuditAction): string { return actionLabels[action]; }
}
