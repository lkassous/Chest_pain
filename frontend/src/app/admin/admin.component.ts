import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { AdminStats } from '../core/models/admin.models';
import { AdminService } from '../core/services/admin.service';
import { AppIconComponent } from '../shared/components/app-icon.component';

@Component({ selector: 'app-admin', imports: [CommonModule, AppIconComponent], templateUrl: './admin.component.html', styleUrl: './admin.component.scss' })
export class AdminComponent implements OnInit {
  private readonly adminService = inject(AdminService);
  stats: AdminStats | null = null;
  errorMessage = '';
  ngOnInit(): void { this.adminService.getStats().subscribe({ next: (stats) => (this.stats = stats), error: () => (this.errorMessage = 'Impossible de charger les statistiques.') }); }
}
