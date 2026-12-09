import { Routes } from '@angular/router';
import { AdminComponent } from './admin/admin.component';
import { LoginComponent } from './auth/login/login.component';
import { ChatComponent } from './chat/chat.component';
import { HomeComponent } from './home/home.component';
import { authGuard } from './core/guards/auth.guard';
import { roleGuard } from './core/guards/role.guard';
import { AuthenticatedLayoutComponent } from './layout/authenticated-layout.component';
import { NotFoundComponent } from './shared/components/not-found.component';

export const routes: Routes = [
  { path: '', pathMatch: 'full', component: HomeComponent },
  { path: 'chat', component: ChatComponent },
  { path: 'chat/:conversationId', redirectTo: '/chat' },
  { path: 'admin/login', component: LoginComponent },
  { path: 'login', redirectTo: '/admin/login' },
  { path: 'register', redirectTo: '/' },
  {
    path: '',
    component: AuthenticatedLayoutComponent,
    canActivate: [authGuard],
    children: [
      { path: 'admin', component: AdminComponent, canActivate: [roleGuard], data: { roles: ['ADMIN'] } },
      { path: 'admin/users', redirectTo: '/admin' },
      { path: 'admin/audit', redirectTo: '/admin' },
    ],
  },
  { path: '**', component: NotFoundComponent },
];
