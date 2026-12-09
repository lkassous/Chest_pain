import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AdminService } from './admin.service';

describe('AdminService', () => {
  let service: AdminService;
  let httpMock: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [AdminService, provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(AdminService);
    httpMock = TestBed.inject(HttpTestingController);
  });
  afterEach(() => httpMock.verify());

  it('uses the protected NestJS administration endpoints', () => {
    service.getStats().subscribe();
    httpMock.expectOne('http://localhost:3000/admin/stats').flush({ totalUsers: 1, activeUsers: 1, totalConversations: 1, totalQuestions: 1, conversationsToday: 1, questionsToday: 1 });
    service.getUsers().subscribe();
    httpMock.expectOne('http://localhost:3000/admin/users').flush([]);
    service.deactivateUser('user-id').subscribe();
    const deactivate = httpMock.expectOne('http://localhost:3000/admin/users/user-id/deactivate');
    expect(deactivate.request.method).toBe('PATCH');
    deactivate.flush({});
    service.activateUser('user-id').subscribe();
    const activate = httpMock.expectOne('http://localhost:3000/admin/users/user-id/activate');
    expect(activate.request.method).toBe('PATCH');
    activate.flush({});
    service.getAuditLogs().subscribe();
    httpMock.expectOne('http://localhost:3000/admin/audit-logs').flush([]);
  });
});
