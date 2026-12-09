import { User } from './auth.models';

export interface AdminStats {
  totalUsers: number;
  activeUsers: number;
  totalConversations: number;
  totalQuestions: number;
  conversationsToday: number;
  questionsToday: number;
}

export type AuditAction =
  | 'LOGIN'
  | 'LOGOUT'
  | 'CREATE_CONVERSATION'
  | 'SEND_MESSAGE'
  | 'DELETE_CONVERSATION'
  | 'ADMIN_DISABLE_USER'
  | 'ADMIN_ENABLE_USER';

export interface AuditUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
}

export interface AuditLog {
  id: string;
  action: AuditAction;
  entity: string | null;
  entityId: string | null;
  createdAt: string;
  user: AuditUser | null;
}

export type AdminUser = User;
