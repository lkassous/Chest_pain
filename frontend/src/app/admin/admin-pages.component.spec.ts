import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Type } from '@angular/core';
import { of } from 'rxjs';
import { AdminComponent } from './admin.component';
import { AdminUsersComponent } from './admin-users.component';
import { AdminAuditComponent } from './admin-audit.component';
import { AdminService } from '../core/services/admin.service';
import { AuthService } from '../core/auth/auth.service';
import { AdminUser } from '../core/models/admin.models';

describe('Administration pages', () => {
  const user: AdminUser = { id: 'user-id', firstName: 'Nurse', lastName: 'Demo', email: 'nurse@demo.local', role: 'USER', isActive: true, createdAt: '2026-01-01T00:00:00.000Z', lastLoginAt: null };
  let adminService: jasmine.SpyObj<AdminService>;

  beforeEach(() => {
    adminService = jasmine.createSpyObj<AdminService>('AdminService', ['getStats', 'getUsers', 'activateUser', 'deactivateUser', 'getAuditLogs']);
    adminService.getStats.and.returnValue(of({ totalUsers: 2, activeUsers: 2, totalConversations: 3, totalQuestions: 4, conversationsToday: 1, questionsToday: 2 }));
    adminService.getUsers.and.returnValue(of([user]));
    adminService.deactivateUser.and.returnValue(of({ ...user, isActive: false }));
    adminService.activateUser.and.returnValue(of(user));
    adminService.getAuditLogs.and.returnValue(of([{ id: 'audit-id', action: 'SEND_MESSAGE', entity: 'Message', entityId: 'message-id', createdAt: '2026-01-01T00:00:00.000Z', user: { id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName } }]));
  });

  async function createComponent<T>(componentType: Type<T>): Promise<ComponentFixture<T>> {
    await TestBed.configureTestingModule({
      imports: [componentType],
      providers: [
        { provide: AdminService, useValue: adminService },
        { provide: AuthService, useValue: { currentUserSnapshot: { id: 'admin-id' } } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(componentType);
    fixture.detectChanges();
    return fixture;
  }

  it('renders the dashboard KPI cards', async () => {
    const fixture = await createComponent(AdminComponent);
    expect((fixture.nativeElement.textContent as string)).toContain('Utilisateurs actifs');
    expect((fixture.nativeElement.textContent as string)).toContain('Questions aujourd’hui');
  });

  it('lists users and changes a user status after confirmation', async () => {
    const fixture = await createComponent(AdminUsersComponent);
    spyOn(window, 'confirm').and.returnValue(true);
    const component = fixture.componentInstance;
    component.changeStatus(user);
    expect(adminService.deactivateUser).toHaveBeenCalledWith('user-id');
    expect(component.users[0].isActive).toBeFalse();
  });

  it('renders a readable audit action', async () => {
    const fixture = await createComponent(AdminAuditComponent);
    expect((fixture.nativeElement.textContent as string)).toContain('Question envoyée');
  });
});
