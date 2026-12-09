# Frontend — Chest Pain Assistant

Application Angular 20 standalone du MVP. Elle communique uniquement avec l’API NestJS configurée dans `src/environments/environment.ts` ; elle n’appelle jamais Brave ni OpenAI directement.

## Structure

```text
src/app/
├── home/          Accueil public responsive
├── auth/          Connexion administrateur
├── chat/          Chat public, réponse documentaire et citations
├── admin/         Tableau de statistiques
├── core/          Auth, guards, interceptors, modèles, services
├── layout/        Layout des pages hors chat
└── shared/        Composants partagés, dont la page 404
```

## Routes

- `/` (accueil)
- `/chat` (public, sans compte, aucune conservation après fermeture de l’onglet)
- `/admin/login`
- `/admin` (administrateur)

`AuthGuard` et `RoleGuard` protègent l’administration ; le backend NestJS impose également le rôle ADMIN.

## Authentification

Seuls les administrateurs se connectent. Le JWT Bearer est centralisé dans un `TokenService` et l’intercepteur l’ajoute exclusivement aux requêtes vers NestJS. Le chat infirmier utilise `POST /chat/public`, n’envoie aucun JWT nécessaire et ne persiste pas l’historique.

## Configuration et commandes

```bash
npm install
npm start
npm run build
npm test -- --watch=false
```

Le serveur Angular local est disponible sur `http://localhost:4200`. Il n’existe pas encore de script lint frontend.

Le chat lit `/health` pour afficher le mode mock. Le disclaimer médical et la bannière DEMO restent visibles sans exposer de détails techniques.
