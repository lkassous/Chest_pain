import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';

@Component({
  selector: 'app-not-found',
  imports: [RouterLink],
  template: `
    <main class="not-found" aria-labelledby="not-found-title">
      <section>
        <p>Erreur 404</p>
        <h1 id="not-found-title">Page introuvable</h1>
        <p>La page demandée n’existe pas ou n’est plus disponible.</p>
        <a [routerLink]="destination">{{ destination === '/chat' ? 'Retour au chat' : 'Retour à la connexion' }}</a>
      </section>
    </main>
  `,
  styles: `
    .not-found { display:grid; min-height:100vh; place-items:center; padding:2rem; background:#f5f8f9; color:#1b373e; }
    section { width:min(100%,34rem); padding:2rem; border:1px solid #dce6e8; border-radius:.8rem; background:#fff; text-align:center; box-shadow:0 .4rem 1.2rem rgb(29 61 69 / 6%); }
    h1 { margin:.4rem 0 .7rem; }.not-found p { color:#5f767b; }.not-found a { display:inline-block; margin-top:1.2rem; padding:.65rem .9rem; border-radius:.45rem; background:#176e78; color:#fff; font-weight:700; text-decoration:none; }
  `,
})
export class NotFoundComponent {
  private readonly authService = inject(AuthService);
  readonly destination = this.authService.isAuthenticated() ? '/chat' : '/login';
}
