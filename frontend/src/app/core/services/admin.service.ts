import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AdminStats, AdminUser, AuditLog } from '../models/admin.models';

@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly endpoint = `${environment.apiUrl}/admin`;

  constructor(private readonly http: HttpClient) {}

  getStats(): Observable<AdminStats> { return this.http.get<AdminStats>(`${this.endpoint}/stats`); }
  getUsers(): Observable<AdminUser[]> { return this.http.get<AdminUser[]>(`${this.endpoint}/users`); }
  activateUser(id: string): Observable<AdminUser> { return this.http.patch<AdminUser>(`${this.endpoint}/users/${id}/activate`, {}); }
  deactivateUser(id: string): Observable<AdminUser> { return this.http.patch<AdminUser>(`${this.endpoint}/users/${id}/deactivate`, {}); }
  getAuditLogs(): Observable<AuditLog[]> { return this.http.get<AuditLog[]>(`${this.endpoint}/audit-logs`); }
}
